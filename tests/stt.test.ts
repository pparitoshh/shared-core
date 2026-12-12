import { test } from 'node:test'
import assert from 'node:assert/strict'
import { transcribe, extFromType, HALLUCINATED } from '../src/stt/index.js'

const blob = (size: number, type = 'audio/webm') => new Blob([new Uint8Array(size)], { type })
const okFetch = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch

test('extFromType maps mime types to accepted extensions', () => {
  assert.equal(extFromType('audio/webm'), 'webm')
  assert.equal(extFromType('audio/mpeg'), 'mp3')
  assert.equal(extFromType('audio/x-m4a'), 'm4a')
  assert.equal(extFromType('audio/mp4'), 'mp4')
  assert.equal(extFromType('audio/wav'), 'wav')
  assert.equal(extFromType('audio/ogg'), 'ogg')
  assert.equal(extFromType(''), 'webm')
})

test('HALLUCINATED: whisper captions for silence are dropped', () => {
  assert.equal(HALLUCINATED.test('Thank you.'), true)
  assert.equal(HALLUCINATED.test('Thanks for watching!'), true)
  assert.equal(HALLUCINATED.test('amara.org'), true)
  assert.equal(HALLUCINATED.test('Bye.'), true)
  assert.equal(HALLUCINATED.test('Log studied ML from 11 to 12'), false)
  // Untrimmed whitespace is not matched by the regex itself — transcribe()
  // trims before testing (the app route trims too), so this is '' by then.
  assert.equal(HALLUCINATED.test('   '), false)
})

test('transcribe: tiny clips short-circuit to empty text', async () => {
  const r = await transcribe(blob(100), 'k', { fetchImpl: okFetch({ text: 'hi' }) })
  assert.deepEqual(r, { text: '', ms: r.ms })
})

test('transcribe: multipart request carries file/model/prompt and returns cleaned text', async () => {
  let seen: { url: string; headers: Record<string, string>; body: FormData } | null = null
  const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
    seen = {
      url: String(url),
      headers: init?.headers as Record<string, string>,
      body: init?.body as FormData,
    }
    return new Response(JSON.stringify({ text: '  Log studied ML from 11 to 12  ' }), { status: 200 })
  }) as typeof fetch
  const r = await transcribe(blob(2000), 'test-key', { fetchImpl, prompt: 'vocabulary prompt' })
  assert.equal(r.text, 'Log studied ML from 11 to 12')
  assert.ok(seen!.url.includes('/audio/transcriptions'))
  assert.equal(seen!.headers.Authorization, 'Bearer test-key')
  assert.equal(seen!.body.get('model'), 'whisper-large-v3')
  assert.equal(seen!.body.get('prompt'), 'vocabulary prompt')
  assert.equal((seen!.body.get('file') as File).name, 'speech.webm')
})

test('transcribe: hallucinated transcript becomes empty text', async () => {
  const r = await transcribe(blob(2000), 'k', { fetchImpl: okFetch({ text: 'Thanks for watching!' }) })
  assert.equal(r.text, '')
})

test('transcribe: HTTP failure rejects', async () => {
  const fetchImpl = (async () => new Response('boom', { status: 502 })) as typeof fetch
  await assert.rejects(() => transcribe(blob(2000), 'k', { fetchImpl }), /STT 502/)
})

test('transcribe: oversized audio rejects', async () => {
  await assert.rejects(() => transcribe(blob(26_000_000), 'k'), /Recording too long/)
})
