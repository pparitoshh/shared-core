// The one assistant across all pparitoshh apps. Every app's bot UI, prompts and
// self-identification strings read from here so the identity never drifts.
export const BRAND = {
    name: 'Temo',
    tagline: 'your personal assistant',
    /** Spoken-reply config: apps read this from the package, never hardcoded. */
    voice: {
        // playai-tts was decommissioned by Groq on 2025-12-31; Orpheus is the
        // recommended replacement (note: first use needs one-time terms acceptance
        // by the org admin in the Groq console).
        tts: 'groq:canopylabs/orpheus-v1-english',
        voice: 'hannah',
        fallback: 'device',
    },
};
