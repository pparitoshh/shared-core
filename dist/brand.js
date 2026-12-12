// The one assistant across all pparitoshh apps. Every app's bot UI, prompts and
// self-identification strings read from here so the identity never drifts.
export const BRAND = {
    name: 'Temo',
    tagline: 'your personal assistant',
    /** Spoken-reply config: apps read this from the package, never hardcoded. */
    voice: {
        tts: 'groq:playai-tts',
        voice: 'Arista-PlayAI',
        fallback: 'device',
    },
};
