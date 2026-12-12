export declare const BRAND: {
    readonly name: "Temo";
    readonly tagline: "your personal assistant";
    /** Spoken-reply config: apps read this from the package, never hardcoded. */
    readonly voice: {
        readonly tts: "groq:canopylabs/orpheus-v1-english";
        readonly voice: "hannah";
        readonly fallback: "device";
    };
};
