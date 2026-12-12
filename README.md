# @pparitoshh/shared-core

Shared pure-logic core for the pparitoshh apps (Horarium, HausKasse, MLQuest, IronPulse, TutorGenau). Zero runtime dependencies. All DB I/O, auth, and HTTP routes stay in the consuming apps — this package only holds the decision/validation/parse layers.

**Distribution:** the code is generic and secret-free, so the repo is public and consumers install directly from git — no npm registry auth needed:

```jsonc
// consumer package.json
"dependencies": {
  "@pparitoshh/shared-core": "github:pparitoshh/shared-core#v0.1.0"
}
```

(`github:<org>/<repo>#<tag>` — npm clones the repo and installs the committed `dist/` directly; no build step runs on the consumer side. Note for this machine: local npm 12 runs with `allow-git=root` disabled-by-default policy, so consumer repos need a one-line `.npmrc` containing `allow-git=root`. Vercel's stock npm needs no extra config. If he later adds a classic GitHub token with `write:packages`, the package can also be published to GitHub Packages (`npm.pkg.github.com`) — tradeoff: registry path is faster to install but needs `.npmrc` + `NPM_TOKEN` in every consumer and CI.)

## Modules

| Import | Contents |
|---|---|
| `@pparitoshh/shared-core/ai` | Free-tier LLM router: Groq → NVIDIA → Groq chain (`askJSON`, `askChain`), `parseJSON` |
| `@pparitoshh/shared-core/agent` | Deterministic chat layers: status-update parsing, slot normalization + task resolution, open-chat snapshot/question classification |
| `@pparitoshh/shared-core/core` | `Status`/`TaskRow` types, `validDate`, `validSlot`, `validStatus`, `normalizeSlot`, `summarize` |
| `@pparitoshh/shared-core/dates` | Local-time day keys: `localDate`, `shiftDay`, `weekStart`, `prettyDay`, `prettyWeekRange`, `dayWeekday` |
| `@pparitoshh/shared-core/recurring` | Pattern matching: `PATTERNS`, `matchesDay`, `matchingTemplates`, `buildRecurringRows` |
| `@pparitoshh/shared-core/stt` | Groq Whisper transcription: `transcribe`, `extFromType`, hallucination filter |
| `@pparitoshh/shared-core/voice` | Voice conversation plumbing (browser, no UI): `listenWhisper` (MediaRecorder + adaptive silence detection), `listenWebSpeech`, `speak`, wake lock, plus the pure `TurnTracker`/`buildTranscript`/`cleanSpeechText` decision core — unit-tested in node |
| `@pparitoshh/shared-core` (root) | `BRAND` — the one assistant identity ({ name: 'Temo', tagline }) that every app's bot UI and prompts read | — includes `voice`: { tts: 'groq:playai-tts', voice: 'Arista-PlayAI', fallback: 'device' }, read by `speakReply` in the voice module

All modules are also re-exported from the root entry.

## Usage

```ts
import { askJSON, parseJSON } from '@pparitoshh/shared-core/ai'
import { weekStart } from '@pparitoshh/shared-core/dates'
import { detectStatusUpdate } from '@pparitoshh/shared-core/agent'

const plan = await askJSON('You are a planner.', 'Plan my Monday')
const monday = weekStart('2026-12-12') // '2026-12-07'

// ai reads GROQ_API_KEY / NVIDIA_API_KEY / CHAT_MODEL from the environment.
```

Environment variables (ai/stt only): `GROQ_API_KEY`, `NVIDIA_API_KEY`, optional `CHAT_MODEL`. Nothing else touches the env.

## Development

```sh
npm install
npm test        # node:test via tsx, tests/*.test.ts
npm run build   # tsc -> dist/
```

Publishing a new version: bump `version` in `package.json`, run `npm run build`, **commit `dist/`** (git-dep installs do not build), `git tag vX.Y.Z`, push with tags. Consumers pick the tag up via the git dependency.

See [docs/MIGRATION.md](docs/MIGRATION.md) for what each consuming app should extract next.
