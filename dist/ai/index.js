// Tiny LLM router: free tiers only (Groq first, NVIDIA as fallback).
// One overall wall-clock budget for the whole chain; each model gets a fair slice of what is left.
// App-agnostic: which models run is env-driven (GROQ_API_KEY / NVIDIA_API_KEY / CHAT_MODEL).
const GROQ = 'https://api.groq.com/openai/v1';
const NVIDIA = 'https://integrate.api.nvidia.com/v1';
const CHAIN = [
    { base: GROQ, keyEnv: 'GROQ_API_KEY', model: process.env.CHAT_MODEL || 'openai/gpt-oss-120b', extra: { reasoning_effort: 'low' } },
    { base: NVIDIA, keyEnv: 'NVIDIA_API_KEY', model: 'nvidia/nemotron-3.5-lightning-30b-a3b', extra: { chat_template_kwargs: { enable_thinking: false } } },
    { base: GROQ, keyEnv: 'GROQ_API_KEY', model: 'openai/gpt-oss-20b', extra: { reasoning_effort: 'low' } },
];
/** Pull the first JSON object out of a model reply (handles fences, prose, think blocks). */
export function parseJSON(text) {
    const clean = (text || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```json|```/g, '').trim();
    try {
        return JSON.parse(clean);
    }
    catch {
        const a = clean.indexOf('{');
        const b = clean.lastIndexOf('}');
        if (a >= 0 && b > a)
            return JSON.parse(clean.slice(a, b + 1));
        throw new Error('Model did not return JSON');
    }
}
/** Text prompt -> JSON (Groq first). */
export function askJSON(system, user, budgetMs = 20000) {
    return runChain(CHAIN, [
        { role: 'system', content: system },
        { role: 'user', content: user },
    ], budgetMs, true);
}
/** Raw message-array entry point for callers that need full control over the messages. */
export function askChain(messages, budgetMs = 20000, jsonMode = false) {
    return runChain(CHAIN, messages, budgetMs, jsonMode);
}
async function runChain(chain, messages, budgetMs, jsonMode) {
    const deadline = Date.now() + budgetMs;
    const errors = [];
    const steps = chain.filter((s) => process.env[s.keyEnv]);
    for (let i = 0; i < steps.length; i++) {
        const left = deadline - Date.now();
        if (left < 2500)
            break;
        const slice = Math.floor(left / (steps.length - i));
        const s = steps[i];
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), slice);
        try {
            const res = await fetch(`${s.base}/chat/completions`, {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + process.env[s.keyEnv], 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: s.model,
                    messages,
                    max_tokens: 3000,
                    temperature: 0.1,
                    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
                    ...s.extra,
                }),
                signal: ctrl.signal,
            });
            if (!res.ok)
                throw new Error(`${res.status} ${(await res.text().catch(() => '')).slice(0, 150)}`);
            const data = (await res.json());
            return parseJSON(data.choices?.[0]?.message?.content || '');
        }
        catch (e) {
            const err = e;
            errors.push(`${s.model}: ${err?.name === 'AbortError' ? 'timeout' : err?.message}`);
        }
        finally {
            clearTimeout(timer);
        }
    }
    throw new Error('AI unavailable: ' + errors.join(' | '));
}
