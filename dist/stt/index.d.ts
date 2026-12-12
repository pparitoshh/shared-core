/** Whisper invents captions for silence/noise; drop the classic hallucinations. */
export declare const HALLUCINATED: RegExp;
export type TranscribeOptions = {
    /** Vocabulary prompt to steer recognition (<= 224 tokens). */
    prompt?: string;
    baseUrl?: string;
    fetchImpl?: typeof fetch;
};
export type TranscribeResult = {
    /** Transcribed text, or '' for silence/hallucinated captions. */
    text: string;
    ms: number;
};
/** Map a MIME type onto a file extension Whisper/Groq accepts. */
export declare function extFromType(type: string): string;
/**
 * Transcribe one audio clip through Groq Whisper. Rejects (never resolves with
 * garbage) on HTTP failure; returns { text: '' } for empty/hallucinated audio.
 */
export declare function transcribe(audio: Blob, key: string, opts?: TranscribeOptions): Promise<TranscribeResult>;
