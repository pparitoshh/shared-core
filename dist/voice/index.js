// Voice conversation plumbing for the pparitoshh apps: hands-free capture
// (MediaRecorder -> Whisper STT with adaptive silence detection), a Web Speech
// fallback per turn, spoken replies via speechSynthesis, screen wake lock and
// interruption support. PURE CONTROLLER — no UI, no React, no app state: the
// consuming app renders phases and owns its conversation loop.
import { BRAND } from '../brand.js';
//
// The decision helpers (turn-end detection, transcript rebuild, speech-text
// cleaning, MIME choice) are plain and node-testable; the browser SDK functions
// guard their browser globals so the module imports safely everywhere.
/** Pause that ends a hands-free turn (after speech). */
export const SILENCE_MS = 1000;
/** Give up the turn if nothing was said. */
export const NO_SPEECH_MS = 8000;
/** Hard cap per turn. */
export const MAX_MS = 20000;
/** RMS level that counts as talking (below the adaptive floor). */
export const SPEECH_LEVEL = 0.035;
/** ~130ms of real voice before we consider it speech (raf cadence ~16ms). */
export const MIN_VOICE_TICKS = 8;
/** Leading window used to measure the room's background noise. */
export const FLOOR_MS = 350;
// ---------------------------------------------------------------------------
// Pure decision core (unit-testable)
// ---------------------------------------------------------------------------
/**
 * Turn-end + speech tracker. Feed one RMS sample per tick with a timestamp;
 * the first FLOOR_MS calibrates the room noise floor, then an adaptive
 * threshold decides what counts as voice. End conditions: SILENCE_MS of quiet
 * after real speech, NO_SPEECH_MS without speech, or the MAX_MS cap.
 */
export class TurnTracker {
    t0;
    floor = 0;
    floorN = 0;
    voiced = 0;
    peak = 0;
    spoke = false;
    lastVoice;
    constructor(now) {
        this.t0 = now;
        this.lastVoice = now;
    }
    /** Peak RMS seen so far (0 means a dead mic). */
    get peakLevel() {
        return this.peak;
    }
    /** True once enough voiced ticks accumulated to count as real speech. */
    get isSpeech() {
        return this.spoke;
    }
    /**
     * Feed one sample. Returns the current speech state and whether the turn
     * should end now.
     */
    feed(rms, now) {
        this.peak = Math.max(this.peak, rms);
        if (now - this.t0 < FLOOR_MS) {
            this.floor += rms;
            this.floorN++;
            return { speech: this.spoke, end: false };
        }
        const level = Math.min(0.05, Math.max(SPEECH_LEVEL, (this.floorN ? this.floor / this.floorN : 0) * 3));
        if (rms > level) {
            this.voiced++;
            this.lastVoice = now;
            if (this.voiced >= MIN_VOICE_TICKS)
                this.spoke = true;
        }
        const end = (this.spoke && now - this.lastVoice > SILENCE_MS) || (!this.spoke && now - this.t0 > NO_SPEECH_MS) || now - this.t0 > MAX_MS;
        return { speech: this.spoke, end };
    }
}
/** Adaptive speech threshold for a measured noise floor (sum/n). */
export function speechThreshold(floorSum, floorN) {
    return Math.min(0.05, Math.max(SPEECH_LEVEL, (floorN ? floorSum / floorN : 0) * 3));
}
/**
 * Rebuild one sentence from ALL recognition results so the last word is never
 * dropped: overlapping extensions replace the previous segment instead of
 * appending a duplicate tail.
 */
export function buildTranscript(results) {
    const segs = [];
    for (let i = 0; i < results.length; i++) {
        const t = (results[i]?.transcript || '').trim();
        if (!t)
            continue;
        if (segs.length && t.startsWith(segs[segs.length - 1]))
            segs[segs.length - 1] = t;
        else
            segs.push(t);
    }
    return segs.join(' ');
}
/** Strip emoji/zwj selectors and leading whitespace from text before TTS. */
export function cleanSpeechText(text) {
    return text
        .replace(/\p{Extended_Pictographic}|\u200d|\uFE0F/gu, '')
        .replace(/^[\s\n]+/, '')
        .trim();
}
/** MediaRecorder MIME candidates, most efficient first. */
export const RECORDER_MIMES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
/** First MIME the environment can record, or '' to let the browser choose. */
export function recorderMime(isTypeSupported) {
    if (typeof MediaRecorder === 'undefined' && !isTypeSupported)
        return '';
    const probe = isTypeSupported || ((m) => !!MediaRecorder.isTypeSupported?.(m));
    return RECORDER_MIMES.find((m) => probe(m)) || '';
}
// ---------------------------------------------------------------------------
// Browser SDK (guarded — importable in node, functional only in the browser)
// ---------------------------------------------------------------------------
let stream = null;
let sharedCtx = null;
async function getStream() {
    if (stream && stream.getTracks().every((t) => t.readyState === 'live'))
        return stream;
    stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    return stream;
}
/** Stop all mic tracks (call on unmount / when leaving voice mode). */
export function releaseMic() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
}
/** Whisper path possible: mic access + MediaRecorder exist. */
export function canWhisper() {
    return typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
}
/** Web Speech path possible (no-network fallback). */
export function canWebSpeech() {
    if (typeof window === 'undefined')
        return false;
    const w = window;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}
/**
 * One hands-free turn: record until ~1s of silence after real speech (or the
 * caps), then transcribe through the app's STT endpoint. Rejects
 * { code: 'not-allowed' } when the mic permission is denied,
 * { code: 'mic-silent' } when the mic is dead, and never sends clips without
 * clear speech (transcribers invent text for noise).
 */
export function listenWhisper({ onLevel, onState } = {}, opts = {}) {
    const sttUrl = opts.sttUrl || '/api/chat/stt';
    let cancelled = false;
    const result = (async () => {
        let s;
        try {
            s = await getStream();
        }
        catch {
            throw Object.assign(new Error('Microphone access was denied — allow the mic for this site.'), { code: 'not-allowed' });
        }
        const AC = window.AudioContext ||
            window.webkitAudioContext;
        if (!AC)
            throw Object.assign(new Error('Audio is not supported in this browser.'), { code: 'unsupported' });
        // Chrome starts a context created outside a tap as "suspended": it then reads pure silence.
        if (!sharedCtx || sharedCtx.state === 'closed')
            sharedCtx = new AC();
        const ctx = sharedCtx;
        if (ctx.state === 'suspended') {
            try {
                await ctx.resume();
            }
            catch { }
        }
        const src = ctx.createMediaStreamSource(s);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        src.connect(analyser);
        const buf = new Float32Array(analyser.fftSize);
        const mime = recorderMime();
        const rec = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
        const chunks = [];
        rec.ondataavailable = (e) => {
            if (e.data.size)
                chunks.push(e.data);
        };
        const stoppedP = new Promise((r) => {
            rec.onstop = () => r();
        });
        rec.start(250);
        onState?.('listening');
        let endResolve = null;
        const ended = new Promise((r) => {
            endResolve = r;
        });
        const tracker = new TurnTracker(performance.now());
        const tick = () => {
            if (cancelled)
                return endResolve?.();
            const blind = ctx.state !== 'running'; // the level meter cannot read: end instead of listening forever
            if (blind)
                return endResolve?.();
            analyser.getFloatTimeDomainData(buf);
            let sum = 0;
            for (const v of buf)
                sum += v * v;
            const rms = Math.sqrt(sum / buf.length);
            onLevel?.(Math.min(1, rms / 0.08));
            const { end } = tracker.feed(rms, performance.now());
            if (end)
                return endResolve?.();
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        await ended;
        rec.stop();
        await stoppedP;
        src.disconnect();
        onLevel?.(0);
        if (cancelled)
            return '';
        if (tracker.peakLevel < 0.0005)
            throw Object.assign(new Error('The microphone is not picking up any sound.'), { code: 'mic-silent' });
        if (!tracker.isSpeech)
            return '';
        onState?.('transcribing');
        const blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' });
        const fd = new FormData();
        fd.append('audio', blob);
        const r = await fetch(sttUrl, { method: 'POST', body: fd });
        if (!r.ok)
            throw Object.assign(new Error(`Speech service error (${r.status}). Try again.`), { code: 'server' });
        const j = await r.json().catch(() => ({}));
        return String(j.text || '');
    })();
    return {
        result,
        stop: () => {
            /* turn ends itself on silence; stop is a no-op for the recorder loop */
        },
        cancel: () => {
            cancelled = true;
        },
    };
}
/**
 * One Web Speech turn (no-network fallback): resolves with the transcript after
 * ~1s of pause following the last recognised words, or when the recogniser
 * ends/errors with whatever it already heard.
 */
export function listenWebSpeech({ onText, onState } = {}) {
    const w = window;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    const fail = (msg, code) => Object.assign(new Error(msg), { code });
    if (!SR)
        return {
            result: Promise.reject(fail('Voice input is not supported in this browser.', 'unsupported')),
            stop: () => { },
            cancel: () => { },
        };
    let cancelled = false;
    const rec = new SR();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    const result = new Promise((resolve, reject) => {
        let full = '';
        let done = false;
        let pauseTimer = null;
        const finish = (v) => {
            if (!done) {
                done = true;
                if (pauseTimer)
                    clearTimeout(pauseTimer);
                resolve(v);
            }
        };
        rec.onresult = (e) => {
            full = buildTranscript(Array.from(e.results).map((r) => r?.[0]));
            onText?.(full);
            if (pauseTimer)
                clearTimeout(pauseTimer);
            pauseTimer = setTimeout(() => {
                try {
                    rec.stop();
                }
                catch { }
            }, 1000);
        };
        rec.onerror = (e) => {
            if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
                done = true;
                return reject(fail('Microphone blocked — allow mic access for this site.', 'not-allowed'));
            }
            finish(full.trim()); // no-speech / aborted / others -> whatever we already heard
        };
        rec.onend = () => finish(full.trim());
        onState?.('listening');
        try {
            rec.start();
        }
        catch {
            done = true;
            reject(fail('Could not start the microphone.', 'audio'));
        }
    });
    return {
        result,
        stop: () => {
            try {
                rec.stop();
            }
            catch { }
        },
        cancel: () => {
            cancelled = true;
            try {
                rec.abort();
            }
            catch { }
        },
    };
}
// Pending speak() finish resolver — cancelSpeaking() fires it so a voice loop
// waiting on playback resumes instantly (interruption support).
let speakFinish = null;
/** True while a speak() is awaiting playback end. */
export function isSpeaking() {
    return speakFinish !== null;
}
/** Stop playback now and resolve the pending speak() (interruption = stop + re-listen). */
export function cancelSpeaking() {
    try {
        ;
        window.speechSynthesis?.cancel();
    }
    catch { }
    try {
        currentAudio?.pause();
    }
    catch { }
    currentAudio = null;
    const f = speakFinish;
    speakFinish = null;
    f?.();
}
/** Speak a bot reply (en-US, ~1.05 rate). Resolves when playback ends or is cancelled. */
export function speak(text, rate = 1.05) {
    return new Promise((resolve) => {
        const w = typeof window !== 'undefined' ? window : undefined;
        const synth = w?.speechSynthesis;
        const clean = cleanSpeechText(text);
        if (!synth || !clean)
            return resolve();
        try {
            synth.cancel();
        }
        catch { }
        const u = new SpeechSynthesisUtterance(clean);
        u.lang = 'en-US';
        u.rate = rate;
        const vs = synth.getVoices?.() || [];
        const v = vs.find((x) => x.lang === 'en-US') || vs.find((x) => x.lang?.startsWith('en'));
        if (v)
            u.voice = v;
        let done = false;
        const finish = () => {
            if (!done) {
                done = true;
                if (speakFinish === finish)
                    speakFinish = null;
                resolve();
            }
        };
        speakFinish = finish;
        u.onend = finish;
        u.onerror = finish;
        // Android sometimes never fires onend: fall back on a length-based timeout.
        setTimeout(finish, 1500 + clean.length * 70);
        synth.speak(u);
    });
}
/** Screen-stay while hands-free is on (best effort — some browsers have none). */
export async function requestWakeLock() {
    try {
        return (await navigator.wakeLock?.request('screen')) || null;
    }
    catch {
        return null;
    }
}
export function releaseWakeLock(lock) {
    try {
        lock?.release?.();
    }
    catch { }
}
// Currently-playing PlayAI TTS element — cancelSpeaking() pauses it.
let currentAudio = null;
/**
 * Speak a bot reply through the app's TTS proxy (Groq Orpheus TTS, base64 wav in
 * a JSON envelope), falling back to the device speechSynthesis voice on any
 * failure: 429/quota, proxy error, timeout (10s) or unsupported environment.
 * Interruptible via cancelSpeaking().
 */
export async function speakReply(text, opts = {}) {
    const clean = cleanSpeechText(text);
    if (!clean)
        return;
    try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 10_000);
        const r = await fetch(opts.ttsUrl || '/api/tts', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ text: clean, voice: BRAND.voice.voice }),
            signal: ctrl.signal,
        });
        clearTimeout(timer);
        if (!r.ok)
            throw new Error(`tts ${r.status}`);
        const j = (await r.json().catch(() => null));
        const b64 = String(j?.audio || '');
        if (!b64)
            throw new Error('tts empty');
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++)
            bytes[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([bytes], { type: j?.contentType || 'audio/wav' }));
        const el = new Audio(url);
        el.playbackRate = opts.rate ? Math.min(1.3, Math.max(0.8, opts.rate)) : 1;
        currentAudio = el;
        await new Promise((resolve) => {
            let done = false;
            const finish = () => {
                if (!done) {
                    done = true;
                    if (currentAudio === el)
                        currentAudio = null;
                    try {
                        URL.revokeObjectURL(url);
                    }
                    catch { }
                    speakFinish = null;
                    resolve();
                }
            };
            speakFinish = finish;
            el.onended = finish;
            el.onerror = finish;
            // Safety net: a stuck element must never wedge the voice loop.
            setTimeout(finish, 2000 + clean.length * 100);
            el.play().catch(finish);
        });
    }
    catch {
        // 429 / quota / timeout / broken proxy / no Audio element -> device voice.
        currentAudio = null;
        await speak(text, opts.rate ?? 1.05);
    }
}
