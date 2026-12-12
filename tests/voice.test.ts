import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  TurnTracker,
  buildTranscript,
  cleanSpeechText,
  recorderMime,
  speechThreshold,
  FLOOR_MS,
  MIN_VOICE_TICKS,
  NO_SPEECH_MS,
  SILENCE_MS,
  MAX_MS,
} from '../src/voice/index.js'

const TICK = 16 // requestAnimationFrame cadence

test('speechThreshold: adaptive floor clamped into the speaking band', () => {
  assert.equal(speechThreshold(0, 0), 0.035) // no floor measured yet -> base level
  assert.equal(speechThreshold(0.001 * 20, 20), 0.035) // quiet room -> base level
  assert.equal(speechThreshold(0.03 * 20, 20), 0.05) // noisy room -> clamp at 0.05
  assert.equal(speechThreshold(0.015 * 20, 20), 0.045) // mid room -> 3x floor
})

test('TurnTracker: silence after speech ends the turn', () => {
  const t = new TurnTracker(0)
  // 400ms of talking at rms 0.1 (well above the base level)
  let now = 0
  let end = false
  let speech = false
  while (now <= FLOOR_MS + 300) {
    ;({ speech, end } = t.feed(0.1, now))
    now += TICK
  }
  assert.equal(speech, true)
  assert.equal(end, false)
  // then silence: the turn ends after SILENCE_MS past the last voice
  now -= TICK
  const tEnd = now + SILENCE_MS + 1
  let sawEnd = false
  while (now <= tEnd + 2 * TICK) {
    ;({ end: sawEnd } = t.feed(0, now))
    if (sawEnd) break
    now += TICK
  }
  assert.equal(sawEnd, true)
})

test('TurnTracker: silence alone never ends the turn while speech never started', () => {
  const t = new TurnTracker(0)
  let now = 0
  let speech = false
  let end = false
  while (now < SILENCE_MS + 100) {
    ;({ speech, end } = t.feed(0.001, now))
    now += TICK
  }
  assert.equal(speech, false)
  assert.equal(end, false) // still within the 8s no-speech window
})

test('TurnTracker: a quiet room floor does not count room noise as speech', () => {
  const t = new TurnTracker(0)
  let now = 0
  let speech = false
  let end = false
  // 350ms floor calibration of a quiet room, then same-level noise forever
  while (now < FLOOR_MS) {
    t.feed(0.002, now)
    now += TICK
  }
  while (now < NO_SPEECH_MS + 2 * TICK) {
    ;({ speech, end } = t.feed(0.002, now))
    now += TICK
  }
  assert.equal(speech, false)
  assert.equal(end, true) // eventually the no-speech cap gives up the turn
})

test('TurnTracker: no-speech cap gives up the turn', () => {
  const t = new TurnTracker(0)
  let now = 0
  let end = false
  while (now < NO_SPEECH_MS + 2 * TICK) {
    ;({ end } = t.feed(0.001, now))
    now += TICK
  }
  assert.equal(end, true)
})

test('TurnTracker: hard cap ends the turn mid-speech', () => {
  const t = new TurnTracker(0)
  let now = 0
  let end = false
  while (now < MAX_MS + 2 * TICK) {
    ;({ end } = t.feed(0.1, now))
    now += TICK
  }
  assert.equal(end, true)
})

test('TurnTracker: peak tracks the loudest sample (dead mic check input)', () => {
  const t = new TurnTracker(0)
  t.feed(0.0001, 10)
  t.feed(0.2, 20)
  t.feed(0.01, 30)
  assert.equal(t.peakLevel, 0.2)
})

test('TurnTracker: MIN_VOICE_TICKS of voice is required before speech is declared', () => {
  const t = new TurnTracker(0)
  for (let i = 0; i < FLOOR_MS / TICK; i++) t.feed(0.001, i * TICK)
  let speech = false
  for (let i = 0; i < MIN_VOICE_TICKS - 1; i++) {
    ;({ speech } = t.feed(0.1, FLOOR_MS + i * TICK))
  }
  assert.equal(speech, false) // 7 voiced ticks: not yet speech
  ;({ speech } = t.feed(0.1, FLOOR_MS + (MIN_VOICE_TICKS - 1) * TICK))
  assert.equal(speech, true)
})

test('buildTranscript: overlapping recognition results never duplicate the tail', () => {
  assert.equal(buildTranscript([{ transcript: 'log' }, { transcript: 'log studied' }, { transcript: 'log studied ML' }]), 'log studied ML')
  assert.equal(buildTranscript([{ transcript: 'add' }, { transcript: 'add gym' }, { transcript: 'add gym 9-10' }]), 'add gym 9-10')
  // Non-overlapping corrections become segments joined with spaces
  assert.equal(buildTranscript([{ transcript: 'studied' }, { transcript: 'ML' }]), 'studied ML')
  // Empty/blank results are skipped
  assert.equal(buildTranscript([{ transcript: '' }, { transcript: 'hi' }, { transcript: '  ' }]), 'hi')
  assert.equal(buildTranscript([]), '')
  // Untrimmed transcripts are normalized
  assert.equal(buildTranscript([{ transcript: '  gym ' }]), 'gym')
})

test('cleanSpeechText: emoji, zwj and padding stripped before TTS', () => {
  assert.equal(cleanSpeechText('🎧 AI Bot says hi'), 'AI Bot says hi')
  assert.equal(cleanSpeechText('  \n Done ✅\n'), 'Done')
  assert.equal(cleanSpeechText('family emoji 👨‍👩‍👧 gone'), 'family emoji  gone') // emoji removed, spacing preserved (TTS reads it fine)
  assert.equal(cleanSpeechText('plain reply'), 'plain reply')
  assert.equal(cleanSpeechText('🎧'), '')
})

test('recorderMime: picks the first supported candidate, empty when none', () => {
  assert.equal(recorderMime((m) => m === 'audio/webm'), 'audio/webm')
  assert.equal(recorderMime((m) => m.startsWith('audio/mp4')), 'audio/mp4')
  assert.equal(recorderMime(() => false), '')
})

test('BRAND: the shared assistant identity is Temo', async () => {
  const { BRAND } = await import('../src/brand.js')
  assert.equal(BRAND.name, 'Temo')
  assert.equal(BRAND.tagline, 'your personal assistant')
})

test('speakReply: falls back to the device voice when the TTS proxy fails', async () => {
  const { speakReply } = await import('../src/voice/index.js')
  await speakReply('Hello from Temo', { ttsUrl: 'http://127.0.0.1:1/nope' }) // resolves, no throw
})

test('speakReply: empty text resolves immediately', async () => {
  const { speakReply } = await import('../src/voice/index.js')
  await speakReply('   ')
})
