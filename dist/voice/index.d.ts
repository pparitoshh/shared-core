/** Pause that ends a hands-free turn (after speech). */
export declare const SILENCE_MS = 1000;
/** Give up the turn if nothing was said. */
export declare const NO_SPEECH_MS = 8000;
/** Hard cap per turn. */
export declare const MAX_MS = 20000;
/** RMS level that counts as talking (below the adaptive floor). */
export declare const SPEECH_LEVEL = 0.035;
/** ~130ms of real voice before we consider it speech (raf cadence ~16ms). */
export declare const MIN_VOICE_TICKS = 8;
/** Leading window used to measure the room's background noise. */
export declare const FLOOR_MS = 350;
export type Signals = {
    /** Live mic level 0..1 (drives any waveform/visual). */
    onLevel?: (v: number) => void;
    /** Phase note: 'listening' | 'transcribing' (+ app-defined states). */
    onState?: (s: string) => void;
    /** Interim transcript (Web Speech fallback). */
    onText?: (t: string) => void;
};
export type ListenHandle = {
    /** Resolves with the final transcript ('' for silence/cancel). */
    result: Promise<string>;
    stop: () => void;
    cancel: () => void;
};
/**
 * Turn-end + speech tracker. Feed one RMS sample per tick with a timestamp;
 * the first FLOOR_MS calibrates the room noise floor, then an adaptive
 * threshold decides what counts as voice. End conditions: SILENCE_MS of quiet
 * after real speech, NO_SPEECH_MS without speech, or the MAX_MS cap.
 */
export declare class TurnTracker {
    private readonly t0;
    private floor;
    private floorN;
    private voiced;
    private peak;
    private spoke;
    private lastVoice;
    constructor(now: number);
    /** Peak RMS seen so far (0 means a dead mic). */
    get peakLevel(): number;
    /** True once enough voiced ticks accumulated to count as real speech. */
    get isSpeech(): boolean;
    /**
     * Feed one sample. Returns the current speech state and whether the turn
     * should end now.
     */
    feed(rms: number, now: number): {
        speech: boolean;
        end: boolean;
    };
}
/** Adaptive speech threshold for a measured noise floor (sum/n). */
export declare function speechThreshold(floorSum: number, floorN: number): number;
type RecognitionAlternative = {
    transcript?: string;
};
/**
 * Rebuild one sentence from ALL recognition results so the last word is never
 * dropped: overlapping extensions replace the previous segment instead of
 * appending a duplicate tail.
 */
export declare function buildTranscript(results: (RecognitionAlternative | undefined)[]): string;
/** Strip emoji/zwj selectors and leading whitespace from text before TTS. */
export declare function cleanSpeechText(text: string): string;
/** MediaRecorder MIME candidates, most efficient first. */
export declare const RECORDER_MIMES: string[];
/** First MIME the environment can record, or '' to let the browser choose. */
export declare function recorderMime(isTypeSupported?: (m: string) => boolean): string;
/** Stop all mic tracks (call on unmount / when leaving voice mode). */
export declare function releaseMic(): void;
/** Whisper path possible: mic access + MediaRecorder exist. */
export declare function canWhisper(): boolean;
/** Web Speech path possible (no-network fallback). */
export declare function canWebSpeech(): boolean;
/**
 * One hands-free turn: record until ~1s of silence after real speech (or the
 * caps), then transcribe through the app's STT endpoint. Rejects
 * { code: 'not-allowed' } when the mic permission is denied,
 * { code: 'mic-silent' } when the mic is dead, and never sends clips without
 * clear speech (transcribers invent text for noise).
 */
export declare function listenWhisper({ onLevel, onState }?: Signals, opts?: {
    sttUrl?: string;
}): ListenHandle;
/**
 * One Web Speech turn (no-network fallback): resolves with the transcript after
 * ~1s of pause following the last recognised words, or when the recogniser
 * ends/errors with whatever it already heard.
 */
export declare function listenWebSpeech({ onText, onState }?: Signals): ListenHandle;
/** True while a speak() is awaiting playback end. */
export declare function isSpeaking(): boolean;
/** Stop playback now and resolve the pending speak() (interruption = stop + re-listen). */
export declare function cancelSpeaking(): void;
/** Speak a bot reply (en-US, ~1.05 rate). Resolves when playback ends or is cancelled. */
export declare function speak(text: string, rate?: number): Promise<void>;
/** Screen-stay while hands-free is on (best effort — some browsers have none). */
export declare function requestWakeLock(): Promise<any | null>;
export declare function releaseWakeLock(lock: any): void;
/**
 * Speak a bot reply through the app's TTS proxy (Groq Orpheus TTS, base64 wav in
 * a JSON envelope), falling back to the device speechSynthesis voice on any
 * failure: 429/quota, proxy error, timeout (10s) or unsupported environment.
 * Interruptible via cancelSpeaking().
 */
export declare function speakReply(text: string, opts?: {
    ttsUrl?: string;
    rate?: number;
}): Promise<void>;
export {};
