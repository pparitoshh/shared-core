// Server-side Whisper STT via Groq (whisper-large-v3, free tier). The caller
// supplies the audio Blob and API key; the consuming app keeps auth and logging.

/** Whisper invents captions for silence/noise; drop the classic hallucinations. */
export const HALLUCINATED = /^(\.|\s|thank you\.?|thanks for watching.*|amara\.org.*|unterschrift.*|ich bin[.!\s]*|bye\.?)$/i

export type TranscribeOptions = {
  /** Vocabulary prompt to steer recognition (<= 224 tokens). */
  prompt?: string
  baseUrl?: string
  fetchImpl?: typeof fetch
}

export type TranscribeResult = {
  /** Transcribed text, or '' for silence/hallucinated captions. */
  text: string
  ms: number
}

const GROQ_STT = 'https://api.groq.com/openai/v1/audio/transcriptions'

/** Map a MIME type onto a file extension Whisper/Groq accepts. */
export function extFromType(type: string): string {
  return /mp3|mpeg/.test(type)
    ? 'mp3'
    : /m4a/.test(type)
      ? 'm4a'
      : /mp4/.test(type)
        ? 'mp4'
        : /wav/.test(type)
          ? 'wav'
          : /ogg/.test(type)
            ? 'ogg'
            : 'webm'
}

/**
 * Transcribe one audio clip through Groq Whisper. Rejects (never resolves with
 * garbage) on HTTP failure; returns { text: '' } for empty/hallucinated audio.
 */
export async function transcribe(audio: Blob, key: string, opts: TranscribeOptions = {}): Promise<TranscribeResult> {
  const doFetch = opts.fetchImpl || fetch
  const t0 = Date.now()
  if (!(audio instanceof Blob) || audio.size < 1000) return { text: '', ms: Date.now() - t0 }
  // Whisper/Groq accepts up to 25 MB — a 20s spoken turn is well under 1 MB webm.
  if (audio.size > 25_000_000) throw new Error('Recording too long')

  const out = new FormData()
  out.append('file', audio, `speech.${extFromType(audio.type || 'audio/webm')}`)
  out.append('model', 'whisper-large-v3')
  out.append('response_format', 'json')
  out.append('temperature', '0')
  out.append('prompt', opts.prompt || 'An English voice note. Time ranges like 9-10 or 18-19.')

  const r = await doFetch(opts.baseUrl || GROQ_STT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: out,
  })
  if (!r.ok) {
    const detail = await r.text().catch(() => '')
    throw new Error(`STT ${r.status}: ${detail.slice(0, 200)}`)
  }
  const j = (await r.json().catch(() => ({}))) as { text?: string }
  const text = String(j.text || '').trim()
  return { text: HALLUCINATED.test(text) ? '' : text, ms: Date.now() - t0 }
}
