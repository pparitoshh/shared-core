# Migration guide — which apps extract what next

Horarium is the proof of migration (v0.1.0). The other apps follow the same rule:
**pure decision/validation/parse layers move into `@pparitoshh/shared-core`; all DB
I/O, auth and HTTP routes stay app-side.** Each app keeps a thin wrapper module so
internal call sites don't churn, then swaps internals for package imports.

## HausKasse (highest-value first — near-verbatim duplication)

- `lib/ai.ts` — almost a byte-for-byte copy of Horarium's old router (same GROQ →
  NVIDIA → GROQ chain, same `parseJSON`; only the model-env var differs:
  `INSIGHT_MODEL` instead of `CHAT_MODEL`). The shared-core chain already reads
  `CHAT_MODEL`; either rename the env var in HausKasse or add an options param to
  `askJSON` for a per-app model override (small package bump).
- `lib/date.ts` — `localDate` is already in core `dates`. The month helpers
  (`monthKey`, `addMonths`, `daysInMonth`, `monthLabel`) are pure and generic:
  add a `months` submodule to shared-core, keep `hauskasse/lib/date.ts` as a
  re-export shim.
- `lib/corrections.ts` — bill-name correction/parse rules are pure matching
  logic; candidate for a `textmatch` module once Horarium's `nameScore`-style
  scoring settles in core `agent`.

## MLQuest (its `lib/ai/` is the most evolved router — consider absorbing, not copying)

- `lib/ai/json.ts` + `lib/paths/parse.ts` — `extractJSON` repairs single-backslash
  LaTeX before parsing and is strictly more capable than core `parseJSON`. The
  right move is to **back-port `extractJSON` into core `ai.parseJSON`** (fences,
  think-blocks, prose, LaTeX-repair in one function) and make Horarium/HausKasse
  benefit, keeping MLQuest's extractJSON as a wrapper during the switch.
- `lib/ai/chat.ts` (`complete`/`completeWithFallback`) — a cleaner fallback
  runner than core's `runChain` (usage callbacks, per-model chains, no
  max_tokens option). Worth a v0.2 consolidation: one shared runner with
  optional config, so all apps stop drifting.
- `lib/ai/models.ts` — provider tables are app config; stay app-side.
- Whisper STT: MLQuest's multipart transcription call (the one Horarium's STT
  route was modeled on) can move onto core `stt.transcribe` directly.

## IronPulse

- `lib/ai.ts` — config-driven router (`config/llm.yaml`, tasks → chains). The
  runner logic duplicates what core `ai` should become after the MLQuest
  consolidation; until then only `parseJSON`-equivalent helpers should move.
- `lib/date.ts` — `localDate`, `daysAgo` overlap core `dates` (`daysAgo(n)` =
  `shiftDay(localDate(), -n)`); swap the internals, keep the file as a shim.
- `lib/groq.ts` — same free-tier chain again; candidate for the shared runner.
- Vision/photo tasks (food/machine/cardio) stay app-side — provider-specific
  payloads, not shared logic.

## TutorGenau

- `lib/groq.ts` — chat-completion chain with fallback; same shared-runner
  candidate after the MLQuest consolidation.
- `lib/date.ts`/`lib/daily.ts` — day-key math overlaps core `dates`; extract the
  pure parts (day keys, streak/level math if pure) and keep Supabase I/O local.
- `lib/talkLevel.ts` — pure level/CEFR mapping; generic candidate for a
  `textmatch`/`levels` module if any other app needs language levels (unlikely —
  low priority).

## Rule of thumb for every extraction

1. Copy the module into `src/<topic>/` with zero schema/DB imports.
2. Port the app's existing e2e expectations into `tests/*.test.ts` as unit tests.
3. Keep the app-side file as a re-export shim first, run the app's full e2e,
   then delete the shim once imports are clean.
4. Bump the package version, tag `vX.Y.Z`, update the consumer's git dependency
   tag, `npm install`, e2e, deploy.

## Upgrading Horarium (proof of migration, v0.1.0)

```sh
# consumer:
npm install @pparitoshh/shared-core@github:pparitoshh/shared-core#v0.1.0
# package release:
npm version patch && git push --tags
```

## Voice module (v0.2.0)

`@pparitoshh/shared-core/voice` owns the hands-free voice plumbing: one-turn
capture (`listenWhisper` with the 350ms adaptive noise floor + ~1s silence
turn-end), the Web Speech fallback (`listenWebSpeech`), spoken replies
(`speak`/`isSpeaking`/`cancelSpeaking`), wake lock, and the pure decision core
(`TurnTracker`, `buildTranscript`, `cleanSpeechText`, `recorderMime`,
`speechThreshold`) with node tests in `tests/voice.test.ts`.

Apps keep the UI (orb/waveform, phases, transcript) and the STT HTTP route
(`listenWhisper` POSTs its clip to the app's `/api/chat/stt`, which uses core
`stt.transcribe` server-side). Horarium's `lib/listen.ts` is now a pure
re-export shim.
