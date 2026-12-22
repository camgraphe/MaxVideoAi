# Audio variants and voice reuse

Local implementation reviewed on 22 December 2026. Existing Audio pack IDs
continue to own billing, Studio workflow certification and saved projects.
Voice, music and sound choices are parameters within a pack. Their runtime
values, route IDs and cost components live in `frontend/src/lib/audio-generation.ts`.
`audio-generate-validation.ts` enforces compatible controls.
`agent-api/audio-capabilities.ts` projects these to Studio, mobile and MCP.
New variants need a provider adapter, a billable component, validation, a
discovery path, a restoration test and an endpoint payload test.

## Choosing the same speaker

Reuse the preset ID and controls within its model family. For a reference,
use the original clean, authorized file for each new line. Type the exact words
in the desired language. A language control guides pronunciation. No translation,
speech conversion, permanent clone, automatic dubbing or lip sync is performed.
The cinematic modes accept 3–10 s clips. They replace the soundtrack and may
trim generated stems to the source duration. The standalone voice preserves
the returned audio file.

| Voice route | Input and provider contract |
| --- | --- |
| [Seed Audio 1.5](https://fal.ai/models/bytedance/seed-audio-1.5/text-to-audio/api) | Direction and optional original recording. The app uses one speaker per request. No named preset. |
| [Qwen3 1.7B](https://fal.ai/models/fal-ai/qwen-3-tts/text-to-speech/1.7b/api) | Choose a preset or [encode one sample](https://fal.ai/models/fal-ai/qwen-3-tts/clone-voice/1.7b/api). The temporary embedding goes directly to synthesis. Never persist its URL. |
| MiniMax Speech 2.8 [HD](https://fal.ai/models/fal-ai/minimax/speech-2.8-hd/api) and [Turbo](https://fal.ai/models/fal-ai/minimax/speech-2.8-turbo/api) | Stock voice with speed, volume and pitch. Use prompt for 2.8, text for Speech-02. |
| [Eleven v4 Turbo](https://fal.ai/models/elevenlabs/tts/eleven-v4-turbo/api) and Eleven v4 | Exact voice ID, stability and similarity. Previews are independent of generation. |

New reference inputs use an owned MP3 or WAV, 2–30 seconds and at most
10 MiB. Check the original bytes with ffprobe before quotation. Temporary
read grants stay out of quote identity. An unavailable source or incompatible
voice must stop preparation. Seed 1.0, Speech-02 and earlier sound choices
retain their original identifiers and payloads.

## Execution

The new paths require configured fal access, enabled model routes, private
storage and working media binaries. Existing Lyria 3 Clip and Pro still need
Google Vertex. The extended MCP gate also requires a configured site executor
or an enabled durable worker. Quoting checks server configuration. It cannot
establish an account's remote entitlement or the perceived similarity of a voice.

[Music 3](https://fal.ai/models/minimax/music-3/api) uses a maximum length,
with section tags on separate lines. [Lyria 3.5](https://fal.ai/models/google/lyria-3.5/api)
takes musical direction and a duration hint. The mixer targets the selected
length. [Stable Audio 3 Medium](https://fal.ai/models/fal-ai/stable-audio-3/medium/text-to-audio/api)
produces ambience. [Mirelo 2.1](https://fal.ai/models/mirelo-ai/sfx2.1/video-to-audio/api)
returns one synchronized stereo effects track. Standalone effects retain
ElevenLabs SFX v3. No new automatic fallback or retry is authorized.

Use the PostgreSQL 17 test helper with tests/audio-current-routes.test.ts,
tests/audio-private-input-access.test.ts, tests/mcp-audio-services-postgres.test.ts
and tests/mcp-audio-public-tools.test.ts. Run the Audio browser tests and the
multitrack render fixture with synthetic sources. The connected Studio browser
fixture archives a committed revision. Changes in a working directory alone
are invisible to that fixture.

Studio sends repeated parameter lists to Milo once for large combinations
of narration, music and synchronized effects. Expand each variant's
`parameterRefs` from its mode's `parameterDefinitions`. The round-trip
test in tests/studio-audio-workflow-discovery.test.ts checks all values,
ranges and defaults. The underlying action and quote formats are unchanged.
The Audio advanced panel identifies the selected stack from the current
quote. Opening a previous voice take can restore the full script or start a
new line using a saved speaker. Direction-only takes have no reuse shortcut.
