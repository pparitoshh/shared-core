// Pure validation/normalization helpers for AI-proposed structured actions.
// The app-side openchat route does the DB reads/writes; these decide WHAT is valid.
import { validDate, validStatus } from '../core/index.js';
import { prettyDay } from '../dates/index.js';
import { normalizeSlot } from '../core/index.js';
import { STATUS_ICON } from './status.js';
/** The user's wall-clock now: {day, "HH:MM"} computed from the client's UTC offset. */
export function userNow(tzOffsetMin) {
    const off = typeof tzOffsetMin === 'number' ? tzOffsetMin : 0;
    const d = new Date(Date.now() - off * 60_000);
    const pad = (n) => String(n).padStart(2, '0');
    return { day: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, hhmm: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` };
}
export function slotEnd(slot) {
    // point slot ('06:45', one-line task) ends at its own time, not midnight
    if (!slot.includes('-'))
        return slot.trim();
    return (slot.split('-')[1] || '00:00').trim();
}
/** Free-tier models write 'Failed'/'Done'/'Postponed' — normalize to the ledger's statuses. */
export function normalizeStatus(v) {
    if (typeof v !== 'string')
        return null;
    const s = v.trim().toLowerCase().replace(/[_-]/g, ' ');
    if (/^(success|succeeded|done|completed|complete|went well|achieved|win)/.test(s))
        return 'Success';
    if (/^(failure|failed|fail|skipped|skip|cancelled|canceled|didn t happen|did not happen|didn t finish|did not finish)/.test(s))
        return 'Failure';
    if (/^(deferred|defer|postponed|postpone)/.test(s))
        return 'Deferred';
    if (/^(todo|pending|not done)/.test(s))
        return 'Todo';
    return validStatus(v) ? v : null;
}
/** Last-resort: read the outcome straight from the user's message for creates. */
export function sniffStatus(message) {
    if (/\b(failed|skipped|didn'?t happen|did not happen|didn'?t finish|did not finish)\b/i.test(message))
        return 'Failure';
    if (/\b(deferr?ed|postponed)\b/i.test(message))
        return 'Deferred';
    if (/\b(finish(ed)?|complet(ed|e)|done|success(ful)?|succeeded|went well)\b/i.test(message))
        return 'Success';
    return null;
}
export function numList(rows) {
    return rows
        .slice(0, 8)
        .map((r, i) => `${i + 1}) ${r.time_slot} ${r.title} (${validStatus(r.status) ? r.status : 'Todo'})`)
        .join('\n');
}
export const mergeNotes = (cur, add) => add ? (cur ? (cur.includes(add) ? cur : `${cur}; ${add}`).slice(0, 300) : add.slice(0, 300)) : cur;
/** The authoritative row list for the day in question, with past-slot markers. Pure given the rows. */
export function formatDayList(rows, day, now) {
    if (!rows.length)
        return `CURRENT STATE (${day}, authoritative): nothing logged`;
    const out = [`CURRENT STATE (${day}${day < now.day ? ', a past day' : day === now.day ? ', today' : ', a future day'}, authoritative): ${rows.length} tasks`];
    for (const r of rows) {
        const s = validStatus(r.status) ? r.status : 'Todo';
        const past = day === now.day && slotEnd(r.time_slot) <= now.hhmm;
        out.push(`${r.time_slot} ${r.title} — ${STATUS_ICON[s]} ${s}${past && s === 'Todo' ? ' (past, still Todo)' : past ? ' (past)' : ''}${r.notes ? ` (notes: ${r.notes})` : ''}${r.reminder_at ? ' ⏰' : ''}`);
    }
    return out.join('\n');
}
/** Normalize free-tier kind spellings ('update'/'add'/'remove') onto the canonical kinds. */
export function normalizeKind(kind) {
    const k = String(kind || '');
    if (k === 'update' || k === 'status' || k === 'update_status')
        return 'update_status';
    if (k === 'add')
        return 'create';
    if (k === 'remove' || k === 'cancel')
        return 'delete';
    return k;
}
export function precheckProposal(a, refDay, now) {
    const kind = normalizeKind(a.kind);
    const targetDay = a.day && validDate(a.day) ? a.day : refDay;
    const status = normalizeStatus(a.status);
    const name = typeof a.title === 'string' ? a.title.trim().slice(0, 120) : '';
    const notes = typeof a.notes === 'string' ? a.notes.trim().slice(0, 120) || null : null;
    const slot = normalizeSlot(a.time_slot);
    const fromSlot = normalizeSlot(a.from_slot);
    const pastSlot = a.reason === 'past-slot' && (targetDay < now.day || (targetDay === now.day && slotEnd(slot || '') <= now.hhmm));
    if (kind === 'update_status') {
        if (!status)
            return { kind: 'unresolved' };
        return { kind: 'update_status', targetDay, status, name, notes, slot, pastSlot };
    }
    if (kind === 'create') {
        if (!slot)
            return { kind: 'unresolved' };
        return { kind: 'create', targetDay, status, name, notes, slot, pastSlot };
    }
    if (kind === 'move' || kind === 'delete') {
        return { kind, targetDay, name, notes, slot, fromSlot, pastSlot };
    }
    return { kind: 'unresolved' };
}
export function emptyDayReply(day) {
    return `Nothing logged on ${prettyDay(day)} yet — add tasks like "9-10: study ML" first.`;
}
