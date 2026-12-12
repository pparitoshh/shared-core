// Deterministic status-update parsing — pure decision layer extracted from the
// consuming app's bot. Typo-tolerant via token correction and fuzzy name
// matching. Ambiguity never flips silently: callers ask which one.
// All DB I/O stays app-side (see applyStatusUpdate-style wrappers there).
import { shiftDay, weekStart } from '../dates/index.js';
import { validDate, validStatus, slotFromTokens } from '../core/index.js';
export const STATUS_ICON = { Todo: '⏳', Success: '✅', Failure: '❌', Deferred: '⏸' };
const FILLER = new Set([
    'i', 'ive', 'me', 'my', 'we', 'its', 'it', 'is', 'was', 'are', 'the', 'a', 'an', 'for', 'that', 'this',
    'just', 'now', 'already', 'finally', 'so', 'please', 'hey', 'ok', 'okay', 'yeah', 'yep', 'nope', 'and',
    'with', 'on', 'at', 'all', 'did', 'do', 'went', 'not', 'todo', 'been', 'of', 'from', 'some', 'thing',
    'slot', 'the', 'to',
]);
const SUCCESS = new Set(['done', 'finished', 'completed', 'complete', 'success', 'successful', 'succeeded', 'achieved', 'well']);
const FAILURE = new Set(['failed', 'fail', 'failure', 'skipped', 'skip', 'couldnt', 'didnt', 'cancelled', 'canceled']);
const DEFER = new Set(['deferred', 'defer', 'postponed', 'postpone']);
const VERBS = new Set(['mark', 'set', 'done', 'completed', 'complete', 'deferred', 'defer', 'failed', 'skipped', 'postponed', 'postpone', 'update', 'updated']);
const DAY_WORDS = new Set(['today', 'yesterday', 'tomorrow', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']);
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DICT = [...FILLER, ...SUCCESS, ...FAILURE, ...DEFER, ...DAY_WORDS];
export function lev(a, b) {
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array(n).fill(0)]);
    for (let j = 0; j <= n; j++)
        dp[0][j] = j;
    for (let i = 1; i <= m; i++)
        for (let j = 1; j <= n; j++)
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return dp[m][n];
}
/** Fix common status-word typos by snapping to the nearest known word. */
export function correct(tok) {
    if (DICT.includes(tok) || tok.length < 4)
        return tok;
    const max = tok.length >= 6 ? 2 : 1;
    let best = tok;
    let bestD = max + 1;
    for (const w of DICT) {
        if (Math.abs(w.length - tok.length) > max)
            continue;
        const d = lev(tok, w);
        if (d < bestD) {
            bestD = d;
            best = w;
        }
    }
    return best;
}
/**
 * Parse a message into a status update, or null when it is not one. Consumed by
 * the app's chat fast path before any AI call.
 */
export function detectStatusUpdate(message, refDay) {
    let t = message.toLowerCase().replace(/[’‘`]/g, "'").replace(/n't\b/g, 'nt');
    let day = refDay;
    const dm = t.match(/\b\d{4}-\d{2}-\d{2}\b/);
    if (dm) {
        if (validDate(dm[0]))
            day = dm[0];
        t = t.replace(dm[0], ' ');
    }
    else if (/\byesterday\b/.test(t))
        day = shiftDay(refDay, -1);
    else if (/\btomorrow\b/.test(t))
        day = shiftDay(refDay, 1);
    else {
        const wd = WEEKDAYS.findIndex((w) => new RegExp(`\\b${w}\\b`).test(t));
        if (wd >= 0)
            day = shiftDay(weekStart(refDay), (wd + 6) % 7);
    }
    // time ranges become slots and vanish from the text (never match inside dates);
    // compact tokens count too: '9-930' = 9:00-9:30, '930-10' = 9:30-10:00
    const slots = [];
    const RANGE_TOKEN = String.raw `\d{1,2}(?::\d{2})?|\d{3,4}`;
    t = t.replace(new RegExp(String.raw `(?<!\d)(` + RANGE_TOKEN + String.raw `)\s*[-–]\s*(` + RANGE_TOKEN + String.raw `)(?!\d)`, 'g'), (m, a, b) => {
        const s = slotFromTokens(a, b);
        if (s) {
            slots.push(s);
            return ' ';
        }
        return m;
    });
    // "update the 9 to 10 slot" — 'to'/'till' phrased ranges become slots too
    t = t.replace(new RegExp(String.raw `(?<!\d)(` + RANGE_TOKEN + String.raw `)\s+(?:to|till|until)\s+(` + RANGE_TOKEN + String.raw `)(?!\d)`, 'g'), (m, a, b) => {
        const s = slotFromTokens(a, b);
        if (s) {
            slots.push(s);
            return ' ';
        }
        return m;
    });
    // 'already done with Jim' — a trailing 'with X' is a note, not part of the task name
    let notes = null;
    const wm = message.match(/\bwith\s+([A-Za-z0-9' ]{2,40})\s*$/);
    if (wm) {
        notes = wm[1].trim().replace(/\s+/g, ' ') || null;
        t = t.replace(/\bwith\s+[a-z0-9' ]{2,40}\s*$/, ' ');
    }
    const toks = t
        .replace(/[^a-z0-9 ]+/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map(correct);
    let status = null;
    for (let i = 0; i < toks.length; i++) {
        if (toks[i] === 'not' && SUCCESS.has(toks[i + 1] || ''))
            return null; // 'not done' is ambiguous — let the AI decide
        if (toks[i] === 'not' && toks[i + 1] === 'todo')
            continue; // the classic 'not todo' opener
        const s = SUCCESS.has(toks[i]) ? 'Success' : FAILURE.has(toks[i]) ? 'Failure' : DEFER.has(toks[i]) ? 'Deferred' : null;
        if (s) {
            status = s;
            break;
        }
    }
    if (!status || !validStatus(status))
        return null;
    const nameToks = toks.filter((w) => !FILLER.has(w) && !SUCCESS.has(w) && !FAILURE.has(w) && !DEFER.has(w) && !VERBS.has(w) && !DAY_WORDS.has(w) && !/^\d+$/.test(w));
    const name = nameToks.join(' ');
    const slot = slots[0] || null;
    const first = toks[0] || '';
    // a message with its own title AND a slot (e.g. '9-10: studied ML, success') is a
    // create — only flip status when it opens with a status verb ('completed 10-11')
    if (name && slot && !VERBS.has(first))
        return null;
    if (/\b(add|log|plan|delete|move|journal|remind|stop|resume)\b/.test(t) && !VERBS.has(first))
        return null;
    return { status, name, slot, day, bare: !name && !slot, notes };
}
/** 0..100+ similarity between a name phrase and a task title (substring beats fuzzy tokens). */
export function nameScore(row, name) {
    const q = name.trim().toLowerCase();
    if (!q)
        return 0;
    const title = row.title.toLowerCase().trim();
    if (title.includes(q))
        return 100;
    const qt = q.split(/[^a-z0-9']+/).filter(Boolean);
    const tt = title.split(/[^a-z0-9']+/).filter(Boolean);
    if (!qt.length || !tt.length)
        return 0;
    let hit = 0;
    for (const n of qt) {
        if (tt.some((t2) => t2 === n ||
            (n.length >= 4 && t2.startsWith(n)) ||
            (t2.length >= 4 && n.startsWith(t2)) ||
            (Math.min(n.length, t2.length) >= 5 && lev(n, t2) <= 1)))
            hit++;
    }
    return hit === qt.length ? 60 + hit : hit ? 30 + hit : 0;
}
/** All tasks matching a name phrase and/or slot, best first. */
export function resolveTargets(rows, name, slot) {
    let cands = [];
    if (slot)
        cands = rows.filter((r) => r.time_slot === slot).map((r) => ({ r, s: 1000 }));
    // 'the 9 to 10 slot' vs a 09:00-10:30 task: no exact slot, but the start time pins it
    if (!cands.length && slot) {
        const start = slot.split('-')[0];
        const byStart = rows.filter((r) => r.time_slot.split('-')[0] === start);
        if (byStart.length)
            cands = byStart.map((r) => ({ r, s: 900 }));
    }
    if (!cands.length && name)
        cands = rows.map((r) => ({ r, s: nameScore(r, name) })).filter((c) => c.s > 0);
    cands.sort((a, b) => b.s - a.s || a.r.time_slot.localeCompare(b.r.time_slot));
    // an exact-ish match outranks fuzzy partials: 'extra shopping' must not drag in 'shopping'
    const strong = cands.filter((c) => c.s >= 60);
    const kept = strong.length ? strong : cands.filter((c) => c.s === cands[0]?.s);
    return kept.map((c) => c.r);
}
/** One formatted task line for day listings. */
export function taskLine(r) {
    const s = validStatus(r.status) ? r.status : 'Todo';
    return `${r.time_slot} ${r.title} — ${STATUS_ICON[s]} ${s}`;
}
