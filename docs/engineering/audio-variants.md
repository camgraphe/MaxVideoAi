# Audio variants and voice reuse

Local implementation reviewed on 23 December 2026. Existing Audio pack IDs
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

For `cinematic_voice`, compare the script estimate with the source length
using `audioNarrationWarning`. The console shows the hint beside the script.
The shared quote returned to MCP, Studio and mobile includes an optional
`narrationWarning` for likely overruns. Milo can propose a shorter line
on request. Keep the original until the user applies the edit. The mix
uses the measured picture length, while the price covers the entire line.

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

[Seed 1.0](https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=bytedance/seed-audio-1.0)
allows 2,048 Unicode code points in the complete prompt. The text available
for the line depends on pronunciation, delivery, tone and recording instructions.
Use `audio-seed-prompt.ts` for the actual provider payload and both web counters.
Studio, mobile and MCP expose `scriptGuide` for the default settings.
`validateNewAudioRequest` enforces limits before quoting or looking up the
source video. Keep the shared snapshot normalization stable for earlier jobs.
Never trim an existing line to make it fit or automatically change its speaker.

### From listening to shaping a voice

Filtering the catalogue and playing its samples never modify a draft.
Choosing **Shape a voice** uses the visible filter, or the current speaker
when the filter is empty, as a direction for Seed Audio 1.5. This creates
a new speaker from instructions. It does not imitate the portrait.
The script stays editable and the price is requested again. The saved
`lastPortrait` preference restores the prior named tier and allowed MP3
rate when a portrait is chosen again, including after a reload or import.
Only a deliberate generation sends the approved request.

### What identifies the voice

- Audio and Studio display the same localized pronunciation, mood and speaker
  names from `audio-voice-labels.ts`. Preserve the original language enum,
  model ID and preset ID in every request. Show a maximum for Music 3 duration.
- Named voices have fixed IDs. Filtering the cast by vocal character or
  playing an official sample changes neither the chosen ID nor the quote.
  On a small screen, the three types below the speaker name open the
  corresponding catalogue filter. Select chooses a named speaker.
  Shape a voice explicitly leaves that catalogue.
  Each portrait is a fictional illustration. It does not depict a performer.
- Seed Audio 1.5 uses feminine, masculine or neutral direction when there
  is no recording. A supplied recording determines the speaker instead.
  Show delivery and tone next to the controls. Keep the gender instruction
  out of the provider prompt, Milo context and subsequent quote facts when
  reusing a recording. Legacy Seed keeps its named or automatic preset.
- Starting an import must leave the current voice recoverable. A new
  selection, removal or account switch retires pending work. Turning off
  narration cancels a pending replacement and preserves the earlier recording.
  Clearing an imported voice restores the original named voice and tier.
  Use `voiceOutputForModel` when switching from legacy PCM or Ogg settings.
  Seed 1.5 uses a playable output and requires 48 kHz for Ogg Opus.
- A standalone MP3 rate is not a setting on a video mix. Request
  `mode=cinematic_voice` with `voiceJobId` to recover speaker settings
  suitable for narration over a video. Add the owned source, mood and
  requested layers separately. A new quote and approval are always required.

## Execution

The [server account selection](provider-attempt-lifecycle.md#fal-account-cutover)
checks the explicit override, the direct fal account and the Marketplace key.
Audio discovery and quotes use the same credentials as queue submission.
The new paths require configured fal access, enabled model routes, private
storage and working media binaries. Existing Lyria 3 Clip and Pro still need
Google Vertex. The extended MCP gate also requires a configured site executor
or an enabled durable worker. Quoting checks server configuration. It cannot
establish an account's remote entitlement or the perceived similarity of a voice.

The [Google Lyria 4](https://ai.google.dev/gemini-api/docs/music-generation)
instrumental route requires separate paid Gemini access via
`GOOGLE_LYRIA_API_KEY`. Only the server reads it. Without this credential the
new default stays on Lyria 3.5. Never infer access from credentials for Milo
or Vertex. One request sends musical direction with `store: false`. Use the
completed model output, never a user input part. See the [Interactions
contract](https://ai.google.dev/gemini-api/docs/interactions) and the
[supplier price](https://ai.google.dev/gemini-api/docs/pricing#lyria-4).
The [Lyria 4 guide](https://ai.google.dev/gemini-api/docs/music-generation)
describes an approximate 45-second minimum. A shorter instrumental asks for
the theme in the opening passage. The mixer trims it to the chosen length.
No automatic fallback or retry is authorized.

### Audio pricing

The [Audio engine policy](pricing-engine.md#one-audio-engine-rule-23-december-2026)
targets three times the estimated combined provider cost for every pack,
including existing video soundtracks. The server rounds up once in USD
increments of 0.05. Individual stems and the Quality and Economy controls
never apply their own markup. The Audio policy revision asks first-party
clients to refresh stale prices. Existing installations require the audited
admin confirmation. Previewing a rule or updating a client cannot activate
a new price.

### Recovering a submission

`useAudioSubmission` keeps the same random submission ID for one account
and quoted input across an interrupted request, a pending replay and a
same-tab reload. A deliberate retry submits that ID with the current
approved quote. `audio-web-submission.ts` binds it to the normalized payload
inside the reservation transaction. A pending response acknowledges an
existing job. Only its completed or failed status releases that ID. A late
callback cannot release a newer attempt. The standalone and video views
both leave unrelated drafts usable. The browser never automatically
submits an order. If session storage is denied, recovery lasts only until
that workspace unmounts.

## Guided choices

`audio-quality-options.ts` defines pairs of real settings. These are product
recommendations for fresh drafts. Availability and the current quote decide
what can be offered at a given moment. They carry no measured quality claim.
An unpaired historical choice keeps its original controls and routing.

| Intent | Quality | Economy | Constraint |
| --- | --- | --- | --- |
| Named narration | Eleven v4 or MiniMax 2.8 HD | Corresponding Turbo | Preserve the selected voice ID within the family. |
| New reference | Seed Audio 1.5 | Qwen3 1.7B | Keep the exact original speaker sample. Disable generation while waiting for it. |
| Instrumental | Lyria 4 when configured, otherwise [Lyria 3.5](https://fal.ai/models/google/lyria-3.5/api) | Lyria 3 Clip at 30 s, Pro for longer targets | The prompt gives a duration hint. The mixer targets the requested length. |
| With vocals | [Music 3](https://fal.ai/models/minimax/music-3/api) | [ACE-Step](https://fal.ai/models/fal-ai/ace-step/api) | Music 3 uses a maximum. ACE-Step uses genre tags and a target of at least five seconds. Both require lyrics. |
| Sound effect | [Stable Audio 3 Medium](https://fal.ai/models/fal-ai/stable-audio-3/medium/text-to-audio/api) | [ElevenLabs SFX v3](https://fal.ai/models/elevenlabs/sound-effects/v3/api) through 10 s, then [Stable Audio 3 Small SFX](https://fal.ai/models/fal-ai/stable-audio-3/small/sfx/text-to-audio/api) | Maximum 30 s in the app. |
| Ambience | Stable Audio 3 Medium | Stable Audio 3 Small SFX | The Small route stops at 120 s. |
| Existing video | [Mirelo 2.1 stereo](https://fal.ai/models/mirelo-ai/sfx2.1/video-to-audio/api) | Original synchronized effects route | Preserve source, music and narration choices when changing effects. |

Standalone MP3 narration accepts the rate declared by each provider in
`voiceMp3Rates`. Eleven uses `output_format`. MiniMax uses bits per second
under `audio_setting`. A reference draft parks the catalogue bitrate and
restores it with the original preset. Keep unsupported knobs off the screen
and out of requests. A missing measurement never displays as a zero-length take.

The Audio workspace keeps one duration input per intent. The sound guide
edits only the matching line in the user's prompt. Manual edits remain
authoritative. The two music arrangements have separate drafts. Preserve
lyrics when switching and respect an intentional clear. A Milo action opens
an editable, unsent message. The `song-lyrics` workflow targets only lyrics.
The video workflows distinguish narration from the optional description of
effects. They send no source media or access credentials to Milo.

Studio and MCP project the same available combinations with
`audio-discovery-choices.ts`. Preserve the original capability revision and
all existing variant identifiers. Only a new request receives suggestions.
`voiceJobId` recovers the prior identity and suppresses alternatives.
A take made from a recording automatically uses the same controls as
`withVoiceSample=true`. No client needs to infer the source of the voice.

## Playback and handoff

The server measures 240 stereo peak bins from available audio bytes within
a time and memory bound. There is no additional media fetch. Older jobs or
failed analysis use a plain seek bar. History, sample and take playback share
the transport and wait for Play. Use the existing owner-bound read path.
Reopening a voice take uses `readOwnedVoiceRecord` for both MCP and the web.
The job detail includes `voiceSampleAccess` only for an original recording.
This descriptor identifies the exact Media source and revision. The player
renews access on reuse. A null descriptor means the original is unavailable.
Keep the script, require reattachment and never substitute a preset. Legacy
uploads can play through Media but lack a tool reference. Milo receives only
the presence of that recording. Temporary grants stay out of storage and quotes.

The video dialog resolves a unique owned job output. Studio can insert the
measured original at frame zero, append or replace after a film is selected
and the edit is explicitly applied. Resolve the current account's engines for
audio-to-video or reference-to-video. Require a passage choice when the
source exceeds the selected route. The receiving workspace owns attachment,
editing and the next quote. Gate facial sync on the public creator tool and
a completed voice take. No handoff starts a paid generation.

Use the PostgreSQL 17 test helper with tests/audio-current-routes.test.ts,
tests/audio-private-input-access.test.ts, tests/mcp-audio-services-postgres.test.ts
and tests/mcp-audio-public-tools.test.ts.
`tests/connected-audio-browser-integration.test.ts` covers authenticated job
links, original playback, voice recovery, long legacy scripts and account
isolation in the committed app. It checks a fresh Audio price, recreates the
old inherited and voice-specific rates in disposable PostgreSQL, then revisits
the same drafts after the scoped change. A selected alternative must remain
selected when it becomes cheaper. Run the Audio browser tests and the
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
