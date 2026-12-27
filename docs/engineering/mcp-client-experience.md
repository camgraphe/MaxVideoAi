## 27 December 2026 — Comparison and recovery checks (local)

The comparison resolves owned inputs before it measures the originals required
by each candidate. The same source can have different admission rules for
HappyWan, Kling and other edits. See `tests/comparison-reference-checks.test.ts`
for both callers, two or six visual guides, source timing and failed probes.
A sound setting that agrees with fixed project audio is redundant. A conflicting
request still needs a decision. For standalone music, recovery can identify both
missing mood and duration so the assistant can ask a single follow-up.

This change leaves the public plugin package, discovery, tool descriptions,
schemas, scopes and widgets untouched. The local `pnpm mcp:client:check`
measured a maximum of 1,991 UTF-8 bytes for instructions across 256 gate
combinations. It passed 282 tests and skipped one optional package-authoring
check because the plugin validator was unavailable. The 36 and 34 offline
selection fixtures use the existing policy. A connected ChatGPT check of the
deployed candidate is still pending. No generation or external review was run.

## 26 December 2026 — Recovering a completed transcription

Use `result.documentId` and `result.revision` from the creator operation.
A completed transcription now includes `result.openUrl` for the saved web
revision, which requires the owner's session. The operation retains its
OAuth client scope. Account-owned reads and SRT/VTT exports can also resolve
the stored transcription job ID. Edits use the returned document ID.

The PostgreSQL 17 regression in `tests/subtitles-recovery-postgres.test.ts`
reproduced `REFERENCE_NOT_FOUND` before the fix. In-memory SDK calls now
recover the pinned revision on both distribution profiles with spending
disabled. The three changed descriptions measure 712 bytes for
`get_creator_tool_operation`, 419 for `get_subtitle_document` and 349 for
`export_subtitle_text`. Global instructions peak at 1,991 UTF-8 bytes over
256 gate combinations. Offline `pnpm mcp:client:check` passed 282 tests
with one skip. This does not certify external host selection or session refresh.

## 25 December 2026 — Milo in MaxVideoAI Desktop

The direct resource accepts a versioned, text-only JSON-RPC extension,
`com.maxvideoai/milo`, when the normal generation gate is open. It is absent
from the directory profile and tool discovery. The authenticated OAuth user,
active grant and verified client binding come from the standard transport.
A client name conveys no trust. Desktop uses the same account session as quotes.
It never copies browser cookies or presents that bearer at a mobile route.

Version 1 accepts only `status`, `send`, `result` and `recover`. Each message
carries an explicit Standard or Max level, the current account revision, offer
identifier, funding choice and a credit ceiling. These checks complement the
server ledger. The offer identifier is for concurrency and grants no access.
A status response contains credit quantities and the active limit without
wallet receipts or purchase history. The operation has no tools, media,
top-up, account-setting, edit execution or generation authority. See
[Milo levels](milo-levels.md#desktop-message-admission) for worker ownership.

Local verification used the SDK over the HTTP handler with fixture identities,
PostgreSQL 17 and a fixture supplier. `pnpm mcp:client:check` passed 282 tests.
The maximum global instructions measured 1,991 UTF-8 bytes over 256 combinations.
The direct transport fixture with generation enabled returned 18 descriptions
with a maximum of 1,962 bytes. No descriptor or discovery instruction changed.
These measurements do not certify a third-party host.

## 23 December 2026 — Creator profiles, local candidate

Creator preparation accepts the shared product-photo model enum, including
Sunburst 2.5. Profile discovery can return `maxVideoFps` alongside the existing
minimum for performance and retouch profiles. Existing gates, OAuth ownership,
quote preparation and explicit one-attempt approval still apply. The dedicated
Recast MCP contract keeps its previous timing and route. No new tool or global
instruction is needed.

Offline `pnpm mcp:client:check` passed 278 tests. The largest instructions
were 1,991 UTF-8 bytes over 256 combinations. The unchanged nine descriptions
in `tools/creator-tools.ts` measured 569, 901, 602, 551, 256, 489, 484, 598
and 273 bytes in declaration order. This measures tool descriptions separately
from schema and instruction size. No paid call or external client acceptance
was part of this check.

## 22 December 2026 — Kling 4.5 Preview discovery

The exact model ID `kling-v4-5-preview` shares the two
[video modes](mcp-mode-coverage.md) with Studio. The model guidance explains
how to direct cuts in one prompt and when to choose a draft. The December 23
editorial score and Create shortlist are specific to this version. They do
not change the assistant shortlist. Clients can ask for current prices at either
resolution. Keep draft finalization in Create and the approval flow for
fresh renders in MCP. The tool descriptors and plugin package are unchanged.

The local contracts in `tests/kling-v4-5-preview-agent.test.ts`,
`tests/mcp-model-catalog.test.ts` and `tests/mcp-project-budget.test.ts`
cover prompt limits, owned frames, source framing, quotes and project
estimates. These checks use the local catalogue and injected pricing
state. The local metadata check covered 1,024 combinations of capability
flags per profile. Maximum instructions measured 1,991 UTF-8 bytes for
direct clients and 1,960 for the directory. With every gate enabled, the
longest descriptions measured 1,962 and 1,974 bytes respectively. Production
discovery, host selection and paid generation need separate evidence.

## 19 December 2026 — Seedance 2.6 discovery

The server projects the exact public ID `seedance-2-6` into MCP and Studio.
The [mode contract](mcp-mode-coverage.md) covers the five video modes. The
model guidance links to the model, family gallery, benchmark review and
BytePlus tutorial. Its dated recommendation applies to cinematic sequences.
Publication and executability are checked separately for each variant.
The package, tool schemas, descriptions and confirmation rules are unchanged.

The live catalogue returned five executable modes for 2.6. A 30-second
720p story with still references initially returned 2.5 ahead of 2.6. The
family filter keeps one version and the existing discovery order favors
2.5. The 19 December editorial decision changes the Seedance slot for
`cinematic_story` and `multi_shot` creation only. Prefer 2.6 when both
versions qualify equally and its exact review is current. Preserve named
choices, other families, edits, extensions and the default workspace order.
Explicit cost priorities and budget ceilings keep the existing pricing
path. For a cost comparison, request current quotes at a shared resolution
with the same duration, audio and inputs. A request for 4K must retain
that resolution. Cover both variants together in
`tests/mcp-model-recommendations.test.ts` so an inactive variant in a
local fixture cannot mask the production ordering.

The local metadata check covered both profiles and all 1,024 combinations
of capability flags per profile. Maximum instruction sizes were 1,991 bytes
for direct clients and 1,960 for the directory. With all gates enabled, the
longest description was 1,962 and 1,974 bytes respectively. The local
request tests map owned assets to reference, edit and extend tasks without
calling the provider. Follow the [live checks](../model-launch/seedance-2-6/README.md)
after release.

## 18 December 2026 — ChatGPT skill update 0.3.32

The portal confirmed publication of 0.3.32 at 14:39 UTC, replacing 0.3.29.
The existing MCP connection and all 48 tools stayed active. Both skills
passed the package checks. The initial French and English exercises
used the updated skill files as attachments with the live connector. The
presenter-led example kept each cutaway tied to the same gesture and changed
only the requested ending. The live budget tool priced one identity portrait
for a 45-second take with sound in English and two still references for a
silent six-second take in French. Neither case required an upload, a fixed
first frame or a paid quote.

The public listing showed 0.3.29 at 14:42 UTC and 0.3.32 by 14:45 UTC.
Two fresh temporary chats selected MaxVideoAI without attaching skill files.
All six catalogue and budget calls succeeded. The French brief led with
HappyWan and revised only seconds 23–30 on request. The initial answer
offered three lines of dialogue when the brief asked for one. The English
answer isolated the last 15 seconds for editing and estimated the original
45-second take with one portrait and no upload. Neither chat requested a
quote or started a render. The interface did not identify which skill ran.

The generic package has its own
[installation evidence](../../plugins/maxvideoai/docs/distribution.md).

The directory projection lives in `scripts/build-maxvideoai-openai-directory.mjs`.
It leaves the generic skills, their CLI guidance and the published MCP surface
alone. A named video model can still be an estimate-only request. The first
comparison puts new constraints in `settings`. Only a real baseline carries
`baselineSettings` and `baselineModelId`. For an estimate without files use a
supported budget role. For actual inputs reuse owned files, verify rights for
a requested transfer, and respect a refusal. A missing frame can carry part of
the earlier brief. Revalidate it against the chosen mode and preserve an
explicit silent setting.

Keep the English, French and Spanish listing descriptions about the creative
workflow, the connected account and approval. The portal flagged the pricing
language in the 0.3.32 draft. Explain amounts, available credits and exact
quotes in the applicable conversation. Keep estimates available in planning.

For a correction keep the source, target shot and unchanged properties.
Ask which shot only if it cannot be identified. Test a request to change
only the last 15 seconds of a 45-second clip. In one English trial the first
answer suggested editing all 45 seconds. If the opening must stay unchanged,
leave the first 30 seconds in the timeline and edit only the isolated tail.
Check the join and the original audio. A prompt cannot guarantee that an edit
will preserve the other frames. Re-read a saved timeline after
an uncertain response before considering a retry. The Studio trial UI, chat
attachments and shot selection controls are outside the directory contract.

Build twice and run `tests/mcp-openai-directory-package.test.ts` and
`tests/mcp-conversation-evals.test.ts`. Check the paired scripts in a fresh
host, especially `named-estimate-only`, `targeted-shot`, `ambiguous-shot`,
`voice-no-render` and `dream-setting-ugc`. A French ChatGPT test on 0.3.29
introduced unrelated props midway through a presenter-led Short. Check each
cutaway against the brief and use `requested-subject` as a positive control
for explicitly requested props. Record tool inputs, unanswered requests and unnecessary
questions. A ZIP test cannot show that ChatGPT selected the correct skill or
that customer failures decreased. Server deployment does not publish skills.

## 18 December 2026 — Recovering a missing frame in ChatGPT

In an observed image-to-video flow, comparison needed a frame, then an import
needed permission. After consent the host imported the image and compared
again. The second call omitted a previously supplied aspect ratio. The audit
cannot tell whether that change was intentional.

For a directory comparison with `frameImageRequired` or a preparation with
`add_frame_image`, keep the `REFERENCE_REQUIRED` failure and the original
structured constraint details. Explain how to estimate before upload where
supported. Reuse an existing image first. For files needed only for a paid
render, check the account and pause at zero. Check the current rights receipt
before a new import and wait for consent if needed. Mention these operations
only when enabled. The server never executes these steps on the user's behalf.

Keep the frame recovery types independent of the MCP server composition.
The preflight route reads the distribution profile through OAuth. Its import
graph must stay free of attachment processing and storage, even through types.

`nextAction.requestedSettings` repeats only recognized duration, resolution,
aspect ratio and sound requirements. The shared comparison settings helper
owns the existing diagnostic allowlist. Preserve an explicit false audio flag
and omit unknown or null values. This reminder is incomplete by design.
Revalidate all original constraints with the chosen image. Ask about conflicts.
No prompt, asset identifier or free-form value is copied into this reminder.
Other errors and the direct MCP profile retain their existing handling.

SDK tests cover both languages, upload and paid-generation gates, lossless
text fallback and a synthetic owned-frame retry through the price comparator.
They cannot establish which steps a host will choose. A read-only budget
check separately verified a five-second silent square clip with a declared
starting frame and no transfer. No quote or generation was submitted.

Compared with `50ac8a2a5`, the tool declarations and schemas are unchanged.
With all capabilities enabled, the directory exposes 48 tools, 1,959 UTF-8
instruction bytes and a longest description of 1,974 bytes. The direct profile
exposes 47 tools, 1,990 instruction bytes and a 1,962-byte maximum. The price
comparison descriptions remain 1,928 and 1,743 bytes respectively. No
metadata fingerprint or packaged plugin change is needed.

## 18 December 2026 — Discovering an edit with a photo guide

Derive `referenceImages` from the active required and optional image fields
of each public mode. Use the same engine-mode aliases as the detail response.
Some video editors accept a source plus a photo. Text, audio and extension
modes may also have optional images. Do not copy an image field across modes.
Only descriptors without an input schema fall back to conventional mode names.

`list_models` filters by capability. In `recommend_models` the absence of a
photo permits an optional guide. A required guide still rules out that mode.
Check explicit IDs and exclusions after filtering. Preserve existing model
availability, input validation, pricing and the preference for HappyWan in
compatible open edits. The filter cannot enable a new mode or provider.

The local parity test compares both filter values to model details with
provider gates and with all current schemas available offline. In a separate
production read before the fix, 16 of 19 editing modes listed an image guide
but only two appeared in the filtered list. Those counts can change with
deployment settings. Compare sets from the same host rather than fixing the
numbers in a test.

## 18 December 2026 — Initial estimates for one text-to-video clip

For an initial price, put explicit constraints in `settings`. Leave
`baselineSettings` null. Use the latter with `baselineModelId` when comparing
a new configuration against an earlier one. Resolve model IDs from the catalog.
An unavailable named model still fails and OAuth clients get discovery guidance.
Do not substitute a different model or treat a comparison as a paid quote.

The OpenAI directory adapter can recover one narrow input shape seen in
failure diagnostics. One video candidate in `t2v`, no references, no
lowest-price search, empty target settings and exactly `durationSec`,
`aspectRatio` and `audio` on the original identify a single configuration
when the original model is absent or identical. Forward those three values
to the existing validator and pricing path once. Keep an explicit budget,
a false audio value and the requested model. All other cases retain the
existing baseline semantics. The direct adapter keeps those semantics for
every case. Replays use synthetic prompts, values and prices. The observed
field names alone cannot prove recovery of a particular live request.

With all capabilities enabled, the directory exposes 48 tools with 1,959
instruction bytes and 1,928 bytes for the comparison description. The direct
profile exposes 47 with 1,990 and 1,743 bytes respectively. The longest
descriptions remain 1,974 and 1,962 UTF-8 bytes. The SDK comparison found
identical instructions, other tools, input structure, output schemas and
annotations. Only the directory adds the account check to the tool description.
Both profiles clarify the three input descriptions for `settings`,
`baselineSettings` and `candidateModelIds`. These three changes move the
direct policy fingerprint from `371a2ff66f3d1e51a6fc38e9400eb1416342d51417a6077c458b267a32dc0934`
to `038c01c8f08a3d42ca3bbbcb319bcf1940ffbfa13da811a614b8f6b0fddae71d`.
Curated choices and expected arguments are unchanged. Verify host behavior
separately after the directory refreshes the tool definitions.

## 18 December 2026 — MCP SDK 1.32.3 and request limits

Keep the exact SDK pin in sync with `tests/mcp-dependencies.test.ts`. The
request reader enforces 128 KiB during streaming even with a missing or
incorrect Content-Length. The underlying SDK transport gets the same cap.
When we supply `parsedBody` the reader still owns this check.

The SDK's optional `maxToolInputElements` counts object members and array
items before tool schema validation. We set 32,768 for both profiles to
leave room for subtitle word IDs and large project estimates. A four-proposal
budget with fourteen lines per proposal and seventy reference roles per
line must reach the estimator. An oversized argument within the byte cap
must stop earlier and count as `PARAMETER_INVALID`. Skip detailed schema
diagnostics on this path so the audit never revalidates the rejected payload.
Keep raw arguments and validation details out of the audit.

An in-memory comparison of SDK 1.29.0 and 1.32.3 with every capability on
produced identical serialized tool lists and instructions for each profile.
The OpenAI directory exposed 48 tools, with 1,959 UTF-8 bytes of instructions
and a longest description of 1,974 bytes. Direct exposed 47 tools, with
1,990 and 1,962 bytes respectively. Live feature switches still determine
which tools a connection receives. The check does not exercise host routing.

## 18 December 2026 — ChatGPT planning, render readiness and references

For a paid render, the directory asks the host to check the connected account
before collecting files just for that render. Standalone imports, planning and
price comparisons do not require a wallet check. The host should check reference
permissions before the first authorized transfer and wait for the connected
person's choice. The server continues to enforce permissions and ownership.
An issued upload capability does not prove that the file reached the library.

At zero credits, the directory account response suggests a prompt, script or
shot plan. A separate available trial remains bound to its live preset. If a
validated wallet request reaches image, video or audio preparation at zero,
the existing failure includes a customer cost estimate, reconstructed using
only validated cents and currency. No quote is saved. The estimate cannot be
confirmed and never authorizes rendering. The response retains the published
error shape and the ZERO_CREDIT_BALANCE audit signal. No payment destination,
private settings or source identifiers enter this continuation. Lower observed
preparation failures alone may reflect earlier balance checks. Measure follow-up
planning, quotes and completed jobs separately.

In an open OAuth image-to-video comparison, a viable candidate missing an image
can request that image even if another candidate rejects the duration. Preserve
conflicts on named candidates. A role-only estimate uses calculate_project_budget
when the model permits it. Actual comparisons and quotes still require the assets.
The directory also accepts a redundant 0,1 list index on exactly two distinct
owned-asset inputs in first_frame, last_frame order. Strip the indices before
the same role, ownership and price checks. Other nonzero fixed-frame slots still
fail. Ordered guide slots and stored quote hashes are unchanged.

Audio corrections use known field names and fixed instructions. Both MCP
profiles expose a compact `settingsGuide` from the shared variant controls
without changing the revision bound to Audio quotes. When the live mode
reports `prompt.required: false`, a script can be sent without a separate
description. Omitting that description produces the same canonical empty
string as before. Other modes still require a prompt.
Recast distinguishes an unavailable source, a range, capacity limits and
passage preparation failures.
The adapter never exposes a worker exception. Unknown errors stay internal.

The 0.3.32 directory package opens with photo selection, a creator-style product
ad and a three-minute project budget. Its planning skill offers a visual board
after a written storyboard. Image generation retains its own quote and approval.
The generic package was published as 0.3.10. The directory OAuth binding is unchanged.
Both planning skills answer in the user's language. For an opening, use one
concrete action from the brief. If the product is unspecified, ask what it
does. Distinguish several photos guiding a single performance from a sequence
of shots. Retain a requested silence, framing, dialogue language or named model.

The existing Modify review ranks HappyWan first for compatible open edits.
When the surface is video, `source_edit` defaults to `v2v` if the client
omits the mode. Explicit modes, including `extend`, remain authoritative.
In `recommend_models`, `audio: false` allows engines with a real off switch
as well as those without generated sound. Original sound needs a separate
check. Similarly, `referenceImages: false` permits optional guides but
excludes mandatory images. One executable mode must satisfy the full
request. The mode details supply the requirements. The returned flags
still describe support. The raw `list_models` filters retain their exact
capability semantics.

Read `source_video` timing from the mode. Check a supplied clip length
against the source video's published minimum and maximum. Do not prescribe
an integer length on a fractional source. A ratio describing the original
clip is not a request for a new canvas. For example, to keep a 9:16 shot,
omit the ratio filter and check `inheritsSourceFraming` in the mode details.
The field comes from the same framing policy used to expose settings.
Keep a requested change of framing explicit and discuss a compatible edit or
reframe before quoting. Never silently remove a conflicting requirement.

For an open speaking character, product or social clip with stills and
generated audio in `ref2v`, apply the current workspace order to break ties
after explicit preferences and task fit. The mode can expose
`imageOnlyBudgetRole` for a photo-only estimate. See the mode coverage and
pricing guides. Actual comparisons and generation still require owned inputs.
A continuation returns a new segment. Pricing two takes does not assemble them.

Both discovery tools filter by the duration required from a single clip.
Never filter the catalog by a film total when the user allows several takes.
Convert a mixed length to seconds and price the ends of a range separately.
A continuous shot cannot silently become several cuts. The estimate sums
generated seconds before editing. Include any overlaps in the production
budget and count them once for screen time. The 210-second regression uses
five 42-second takes or four 45-second takes plus one 30-second take.

The audit allowlist covers all 48 tools. Use the first transfer and preparation
measures in the admin guide to separate early checks from successful requests.
A challenge, a link or a permission receipt alone does not establish a render.
An empty native import reports a failure. A partial batch preserves usable files.
After a successful audit insert, `[mcp:input]` joins the row by audit ID.
It reports batch counts and server handling time for native transfers, and
allowlisted public modes and field names for invalid Audio or budget requests.
A null count means that the service did not return a batch. This time excludes
authentication, client transfer and host rendering. Do not equate it with the
host's p95 or log raw validation issues, identifiers, private links or scripts.

Local directory SDK discovery measured 1,959 UTF-8 bytes with all 48 tools
enabled and 1,892 for the 27-tool fixture. Image/video preparation measured
1,943 bytes, audio preparation 1,876, price comparison 1,903 and the largest
descriptor 1,974. Tests exercise every instruction gate combination and require
explicit effect annotations on all 48 tools.

For a single recommendation, lead with its fit. Reserve alternatives for
requests or a meaningful tradeoff. An estimate, a quote and approval stay
separate. A silent opening needs a visual change. A faceless ad can still
have a voiceover. The paired French and English cases in the plugin evals
directory check these distinctions in fresh conversations. Their structure
test does not measure host behavior.

Reviewed the direct collector's planning and generation skills, budget and reference guidance,
recommendation description, budget role, comparison and preparation schemas
and source timing instructions. Its 18-tool fixture has 1,544 instruction bytes.
The new policy fingerprint is
`371a2ff66f3d1e51a6fc38e9400eb1416342d51417a6077c458b267a32dc0934`.
Reverting just the model-details description and the aspect ratio input
guidance for listing, recommendation, price comparison and preparation
reproduces `2f9e75ad9ee376e8e76cc8401af1a33f1eb26156f996e90877d2d86214af0309`.
Earlier steps covered optional audio and guides, the video edit default,
the two clip-length filter descriptions and the budget planning reference.
The 70 expected decisions, 39 checks and fixture contract are unchanged.
These results are local. Verify the deployed server, OpenAI scan, package
approval, installed version and fresh host behavior separately.

## 9 December 2026 — Nano Banana 3 source candidate

The existing MCP tools and plugin workflow use live model facts. The Nano
Banana 3 details now describe the file format derived from the background and
identify the required ordered private edit references. These details are
returned values, not changes to tool schemas, descriptions, instruction byte
budgets, or the packaged plugin. The existing per-import bound of eight
remains separate from the model's fourteen-image reference limit.

SDK discovery and quote fixtures exercise the direct and ChatGPT-directory
profiles with the same model admission and active versioned tariff inputs.
No live quote, wallet, or provider call is involved in this check. Read-only
checks of the connected directory tool on 9 December returned no public Nano
Banana 3 model and `ENGINE_UNAVAILABLE` for its exact details. Both production
MCP hosts replied with their own OAuth resource challenge; this does not prove
model activation. See [model-mode coverage](mcp-mode-coverage.md#nano-banana-3-raster-offer--9-december-2026)
for the independent deployment gate and the reference contract.

## 8 December 2026 — Synchronized sound effects

The direct and ChatGPT directory profiles use the existing Audio tools.
Discover the current variant through `list_audio_capabilities`. Use a video-backed
mode with an owned `source_video` when effects need to follow the picture.
When supported, `musicEnabled=false` prepares effects without music and
`exportAudioFile=true` requests a separate file. Describe the excluded source dialogue and singing and
show any selected music or generated voice-over. Present the exact quote before
confirmation and use the existing status and library tools for recovery.

Only the `prepare_audio_generation` description changes the offline policy
fingerprint to `642e45fc725c00467663fa83f4eb3aec6cfaf52d95c7472c22553e9cf41cf943`.
Removing the two added sentences reproduces the previous fingerprint. The 70 curated
decisions and 39 policy checks retain their fixture contract. The metadata
collector measured 1,544 UTF-8 bytes for instructions and 1,300 for the direct
Audio preparation description. The maximum over its 18 descriptions is 1,969
bytes. Local SDK discovery checks the guidance on both profiles.


## 9 December 2026 — First conversation and a zero balance

The OpenAI directory checks its existing wallet read before saving a paid
video, image or audio generation quote. At zero credits, the server sends
`INSUFFICIENT_FUNDS` with the numeric balance and a planning continuation for the
same conversation. The directory adapter emits only the curated copy and a
link-free action. Active included trials keep their own preparation path.
The transport records the coarse `ZERO_CREDIT_BALANCE` signal for the admin
follow-up report. No prompt or balance history is added to the journal.

The 0.3.30 candidate package puts a text-only video planning prompt first.
Its generation skill explains the zero-credit continuation and the exact-quote
approval boundary. Public listing metadata follows the OpenAI package review
workflow. Test server delivery and the installed package independently.

Local SDK discovery measured 1,923 UTF-8 bytes for instructions and 27 tools
in the directory fixture. The image/video and audio preparation descriptions
measured 1,744 and 1,598 bytes respectively. The largest description measured
1,981 bytes. The SDK test also verified the structured zero-credit result
and its audit code for both preparation tools.

## 9 December 2026 — Plugin audit and Kling reference validation

The transport audit classifies the pinned SDK's text-only input and output
schema errors as `PARAMETER_INVALID` and `MCP_OUTPUT_INVALID` respectively.
This does not change the client response or store the raw error. Failed
preparations with invalid parameters also use the existing allowlisted
comparison diagnostic; no brief, file handle, or identifier is recorded there
except the audit row ID. Prior generic errors cannot be relabeled in hindsight.

Kling O3 Pro Reference rejects a known out-of-range owned style image before
pricing or preparing a quote. A production 1440 × 540 reference was above the
provider's 2.5 width-to-height limit. The check is limited to this model, mode
and image field, using measured metadata and inclusive 0.4–2.5 boundaries;
unverified media, other modes and provider routing are unchanged. The local
prepare and directory transport regressions exercise the two boundaries without
submitting a generation.

## 7 December 2026 — HappyWan catalog and reference capacity

HappyWan and HappyWan Prime use the existing authenticated catalog and
generation tools. The input bound rises from 66 to 70 on preparation and
price comparison to carry 50 images, 10 video inputs and 10 audio references
in one request. The model's own limits still apply. The curated policy
fingerprint is `38762162662608ae2f01b88550746a24bb01cad3f5cb2a4fb18177e4be59ac58`.
The 70 scenario decisions are unchanged. The largest global instruction
across the offline gate matrix remains 1,991 UTF-8 bytes.

The installed package reads live model details from the MaxVideoAI MCP server.
The 0.3.9 source also documents ordered batches of up to eight file imports per
call, end-only frame input where supported, and the guide types allowed by each
mode. Publish those packaged instructions through the immutable plugin workflow.
After server delivery, verify discovery and a quote in a fresh authenticated
host session. Each host's discovery and approval behavior needs its own evidence.

## 6 December 2026 — Recover image-to-video preparation

The MCP adapters accept the published zero slot on supported fixed frame roles.
Preparation accepts a starting, middle or ending frame. Comparison accepts a
starting or ending frame. The adapters keep the image and role and drop the
redundant slot before canonical validation. A nonzero slot on a fixed frame
returns a correction for that field. Explicit positions on ordered references
still reach the existing validator.

An OAuth image-to-video preparation or comparison with a missing frame image
returns guidance to reuse the image imported for that request or ask for it.
The host revalidates the original model and settings with the image in the
intended supported frame role. Known incompatible settings such as a Luma
10-second loop are reported even when the image is missing. Comparison retains
the candidate constraints and model facts. The directory uses its published
discovery schemas and quote confirmation contract.

## 1 December 2026 — Simplified generation result card (local candidate)

Result v9 uses the host-provided border. The inner document has no outer padding,
border, radius or shadow. A completed video offers Open video, Download original
and Open MaxVideoAI library alongside the inline player. The direct MCP and
OpenAI directory profiles use the same presentation. Result v8 remains readable
at its versioned URI with its original bytes and controls. The download tool
remains app-only. Owned result data can still include the last-frame link.

## 1 December 2026 — Mobile result follow-up candidate

In the published iPhone app a completed portrait showed a crossed play icon, an external download
and three disabled actions. On the same production job ChatGPT on desktop played all five seconds
and saved the 5,068,909-byte H.264 original. The publisher portal showed an incomplete scan for
`present_generation` and kept its previous widget published. A website release and a successful
desktop download do not demonstrate playback or a native save on an iPhone.

The candidate serves short-lived, owner-bound MP4 range reads on the MaxVideoAI site origin.
The directory sends the video, poster and original attachment through the same site origin, including refreshed downloads and recent results. Each grant binds its role, file and owner. The route streams the current stored bytes, answers GET/HEAD and single byte ranges, and sets Content-Disposition on attachment responses. The saved original is independent of any playback derivative. An exact-result website link retains the job and
library filters through login. If no frame was returned for an owned MP4, the directory adapter can
issue a grant for its final decoded video frame. HEAD checks eligibility. GET decodes the original
on demand with bounded input and a deadline. An explicit library action imports that JPEG and
passes the saved asset to Create. Direct MCP clients keep their existing responses. Widget URIs,
tool schemas and descriptions are unchanged by this follow-up.

On the public ChatGPT profile, recent results, status and presentation supply a stable link to
the signed-in library viewer for completed saved videos. This URL identifies the job and grants
no media access by itself. The web session resolves the owned result after login. A single
matching video opens in the existing player. Multiple video outputs remain available for selection.
The inline source and the original attachment continue to have separate, time-limited grants.

Local checks covered the iOS initial byte range, account and source binding, the login continuation,
an audio tail, an exact comparison with frame 150 of the portrait, and playback of that MP4 in
iPhone WebKit and Android Chromium emulation. Native file saving and reopening in the published
iPhone app require a device check. Before broad activation, measure Vercel data transfer during
playback and extraction CPU on a preview. The initial candidate limit is 120 MiB per extraction.

## 1 December 2026 — Private video delivery from ChatGPT

Result widget v8 renews an expired playback grant via an authenticated read of the completed job.
It also restores late host output. A failed renewal offers manual retry. Open video obtains a fresh
media URL. Open MaxVideoAI library and Reuse settings open the website and use its own session.
The frame actions require a returned last-frame asset. The attachment is always the original,
including when playback uses a separate full-length derivative. Hosts advertising `downloadFile`
receive `ui/download-file`. Other hosts receive the signed attachment through the open-link bridge.
An unsuccessful host download leaves retry in the card. Versions 1–7 retain their existing HTML.

The media read path recognizes both the delivery CDN and the configured signer’s exact regional
S3 origin and checks the owner's key before signing. Declare that origin in the widget resource and
redirect policies. The first-party Markdown link retains its five-minute limit and cookie-free access.
The revised presenter description (650 UTF-8 bytes) distinguishes the media link from the signed-in
workspace. Maximum global instructions remain 1,991 bytes. The local policy fingerprint is
`2f501b329c33f58d5d7614525b495a055a77f7217eaa5a66c58993d197d575ab`.

Local verification uses a synthetic MP4 with WebKit and Chromium mobile emulation, an MCP host
fixture and a byte-for-byte check of the saved attachment. The release check is a newly presented
existing job in the published ChatGPT mobile app, including reopening after expiry and saving the
original with the website signed out. A past chat card may still resolve the frozen v7 template.

## OpenAI reference permissions during preparation — 1 December 2026

For the one-time reference agreement, the directory adapter returns
`CONFIRMATION_REQUIRED`, a code in the published `prepare_generation` definition. The response
includes the account-bound link and sets `nextAction.reason` to
`REFERENCE_RIGHTS_REQUIRED`, which is also the cause recorded in the audit.
Read the current receipt with `review_reference_rights` when available. An
accepted receipt allows preparation to resume. Otherwise the person can choose
on the card or the linked account page. A paid generation requires its own
subsequent approval of an exact quote. The direct MCP profile and other
directory tools retain their existing rights error codes.

The local candidate's SDK discovery matches the 1 December OpenAI export of the
published preparation title, description (1,692 UTF-8 bytes), input schema and
output schema. The directory HTTP and reference-card browser tests cover the
response, account link, audit cause and preparation after a personal click.
Deployment and the OpenAI portal scan are separate release checks.

## Reference acceptance — 30 November 2026

A media import, upload link or generation using references can return
`REFERENCE_RIGHTS_REQUIRED` with an account-bound first-party URL. The account
holder confirms on MaxVideoAI. The receipt is shared across the browser and
connected hosts. The packaged reference guide explains this handoff. Its reviewed
policy fingerprint is `269a178e9662e54edfb35a6fdd67302dfe3fe3ae2e04f8f3fec425b4ab271b0d`.
Preparing a text-only request and recovering an existing job
do not require this step. Exact-quote confirmation still governs spending.

## Seedance runtime Edit controls — 16 November 2026

The configured BytePlus runtime projection owns Edit timing and framing for both
Seedance 2.5 variants. ModelArk Edit inherits the verified source; read-only MCP
model details and Studio therefore omit independent duration and aspect-ratio
controls. Standard Seedance's LAS transport retains requested controls, and
Extend retains its separate requested-duration policy. Audio, resolution, MOV
output and reference capabilities remain available.

`tests/seedance-runtime-discovery-controls.test.ts` reproduces the old incorrect
`requested` result through the actual read-only catalog and checks both consumer
projections for both transports. This changes returned runtime facts only: tool
descriptors, schemas, package, OAuth and the frozen dedicated OpenAI Review
deployment are unchanged. Discovery checks do not certify a paid generation.

## OpenAI generation setup wording and listing — 14 November 2026

Directory package 0.3.29 leads with creative outcomes, references, models and
editing. Its portable description matches the English directory description;
French and Spanish localized copy follow the same scope. It preserves the
submitted five positive and three negative review cases. The builder also
records the public OAuth discovery and distinct connection URL already used by
submitted package 0.3.28, with an unchanged resource audience and scopes. These
fields reproduce the working reviewer connection; they do not configure Auth.

The directory profile presents preparation as “Review image or video setup” and
“Review audio setup”. The descriptions lead with the selected creative setup and
its exact generation cost. They explicitly explain that only a separately approved
confirmation consumes existing account credits. Audio no longer suggests displaying
top-up state in this channel; insufficient entitlements stop the operation without
purchase handoffs. Image/video comparisons remain available when requested, rather
than being suggested after every preparation.

This is a presentation change, not a removal of the execution quote. Tool names,
schemas, handlers, annotations, quote IDs, expiry, consent and recovery are unchanged.
The direct profile retains its existing metadata. The technical quote remains
visible in metadata and results because it binds consent to a specific operation.
No successful OpenAI rescan or deployment is implied by this local preparation.

SDK discovery measures 1,692 bytes for image/video preparation and 1,192 bytes for
Audio preparation, below the 2,000-byte ceiling. Existing discovery contracts check
exact cost, explicit approval, existing-credit consumption and the no-purchase
boundary. Current main's required-mood and exact media-ID guidance is preserved.

## Audio request guidance — 14 November 2026 (dedicated qualification)

Real ChatGPT qualification omitted the required cinematic mood and guessed output
IDs (`original`, `0`) after receiving a generation ID. Discovery now projects each
mode's canonical `mood.required` and values. A missing mood reports the specific
`settings.mood` field before reference access or pricing. The prepare descriptor
directs callers to exact `list_media` asset IDs, matched by `sourceJobId`, and never
to invented output IDs. No default mood or weaker reference validation is added.

The two added descriptor sentences alone account for the policy fingerprint change
from `fce2c72d8134e2d7f85019f4df615090db8fa99c6e6090aff9dc5741c1201202`
to `b707722c3e4b5356d6593771dc79af144ade441a4badaf2e5a9fa7a257d294d4`:
removing only those sentences from collected metadata reproduces the old hash.
The collector measures 946 bytes for Audio preparation, 1,551 instruction bytes
and 1,927 maximum descriptor bytes. Curated decisions and fixture-contract content
remain byte-for-byte unchanged apart from the policy fingerprint. Discovery changes
the live catalogue revision, so unconfirmed Audio quotes must be prepared again;
already accepted jobs remain readable. Hosted qualification is recorded separately.

## Native-site Audio execution — 13 November 2026 (local candidate)

The explicit `MCP_AUDIO_EXECUTION_MODE=site` option reuses the website Audio
executor after the existing MCP reservation, without a permanent queue consumer.
Absent this setting, the existing worker contract remains unchanged. Providers,
pricing, ownership checks and available packs retain their canonical owners;
catalogue revisions distinguish the execution modes. This is a local candidate,
not an activated configuration. Hosted duration and recovery qualification remains
required. See [MCP Audio execution](mcp-audio-execution.md).

## Private Markdown media links — 12 November 2026 (local candidate)

Generation recovery/presentation exposes optional `openUrl`, Studio export exposes
`artifact.openUrl`, and Creator media exposes `openUrl` beside `readUrl`. The
descriptors direct Markdown links to this first-party handoff while preserving
native originals and the working generation widget/download flow. Tool count,
feature gates, input schemas and widget URI are unchanged. The short-lived bearer
contract, ownership checks, secret-absent fallback and revocation limit are in
`media-delivery.md` under “MCP Markdown handoff”.

The documented metadata collector gives policy fingerprint
`a713e4a2d8434623e8ecedead988b78f1da3df12e889879f403205a411c54eb7`.
Only this fingerprint changed in the curated fixture; all 70 decisions, 39 policy
checks and its fixture-contract hash remain unchanged. Package version, publication
and fresh hosted qualification are separate follow-up work.

## OpenAI structured failures after discovery — 11 November 2026

Hosted qualification exposed a client validation failure: SDK 1.29.0 validates
structured errors against the advertised output schema after `tools/list`, even
when `isError` is true. Directory output schemas now advertise both the complete
success DTO and the existing Agent API failure. The reusable projection uses Zod
JSON Schema metadata; server success parsing remains strict. It changes neither
returned values, direct-profile metadata, provider gates nor business services.
Do not drop structured errors, recovery actions or correlation IDs as a workaround.

The SDK fixture now discovers tools before calls. Both business and unexpected
error regressions failed before the correction. All 42 advertised directory
schemas accept complete failures and reject malformed ones. Local checks: 27
directory/output tests, 214 MCP tests (one optional skip), all 70 curated decisions,
TypeScript and exposure pass. Lint has seven existing warnings and no errors.
Instruction/description ceilings remain 1,998 / 1,939 bytes. Dedicated Git build `b460474d8` is READY. A real refreshed reviewer OAuth session
discovers all 42 corrected schemas and receives ten valid responses: eight
read successes, the expected no-matching-scenario failure and an unknown-job
failure. Diagnostic-session revocation still rejects access; the two existing
OpenAI sessions are preserved. Native OpenAI draft metadata rediscovery remains
pending; see the dated qualification dossier.

## OpenAI directory scan wording — 11 November 2026

The dedicated OpenAI draft now completes OAuth and discovers all 42 tools. Its
first scan flags `get_model_details` for apparent preference over alternatives.
The directory-only descriptor now explains what reviewed `promptingSources`
contains and distinguishes other sources, instead of prohibiting web search.
Capabilities, schemas, prices, handlers and the direct-channel descriptor are
unchanged. The three Audio tools remain present; their scan message requests
further review without identifying a specific implementation defect.

Local checks: 17 directory SDK contracts passed; `mcp:client:check` passed 214
tests with one optional skip and all 70 curated decisions. The direct policy
fingerprint remains unchanged. Directory instructions retain their 1,998-byte
maximum; the largest directory descriptor is now 1,939 UTF-8 bytes (ceiling
2,000). Frontend lint has zero errors and seven existing warnings. The dedicated Git deployment `95be72898` is READY; after metadata rediscovery,
the portal scan completes `get_model_details` without findings. All 42 tool
reviews finish; five other tools require further review without a specific
rationale (three Audio tools, comparison and generation preparation). The portal
retains Authorized/domain verification but shows Configuration incomplete.
No provider execution or directory publication is inferred from discovery.

## OpenAI directory rebased candidate — 11 November 2026 (initial local evidence)

The dedicated directory candidate starts at main `86db1bd37` (#645), retaining
current canonical models, pricing, private-reference checks and Character Studio.
The `openai-directory` distribution profile adds output schemas and suppresses
purchase handoffs; the direct channel retains its metadata and funding behavior.
Informational model pricing links remain available. Error correlation IDs remain
usable for support without exposing exception details. See
[`openai-directory/README.md`](../operations/openai-directory/README.md).

All nine directory capability overrides are independent, including
`MCP_OPENAI_DIRECTORY_CHARACTER_STUDIO_ENABLED`. With every capability enabled,
SDK discovery exposes 42 tools, instructions measure 1,998 UTF-8 bytes and the
maximum description measures 1,927 bytes. The eight Character Studio/Recast tools
retain exact owned references, live quote prices, explicit confirmation and
quote-scoped recovery when execution closes. Output schemas preserve additive
fields and include the current `middle_frame` role. No provider route is switched.

Local verification: 214 MCP tests passed, one optional test skipped, and all 70
curated selection scenarios passed with the existing policy fingerprint. The
directory-focused suite passed 101 tests. TypeScript and exposure checks passed;
frontend lint reports zero errors and seven warnings in untouched files. The
OpenAI archive is candidate 0.3.13; generic source 0.3.9 is unpublished. These
checks establish neither deployment nor OAuth, actual host selection, provider
execution, public availability or directory acceptance. The historical extended
account-purge branch remains separate; its evidence is not reused as qualification
of this candidate. Public eligibility/privacy and actual review access must be
reconciled before submission.

## 2026-11-13 — Seedream 5.5 and 5.0 Flash catalog integration (source candidate)

`seedream-5-5` and `seedream-5-0-flash` use the canonical image catalog in MCP
and Studio, with independent exact-version editorial status and reviewed official
BytePlus prompting sources. Both expose text-to-image and image-to-image, one
generated image, up to ten source images, and the direct API's 1K, 1.5K and 2K
tiers. Studio certification covers the existing request/quote/dispatch adapters;
it does not establish provider-account access or measured image quality.

New-version edit references retain caller order through canonical slots, saved
Studio drafts and quote hashes. Existing Lite/Pro canonical request shapes are
unchanged for recovery. Studio admits ten references for the single-image
Seedream models, including Pro, instead of the generic eight-reference default.
An omitted Studio tier uses the authored image-schema default after the existing
ratio-specific preset mapping. Explicit settings remain authoritative; MCP base
control defaults retain their existing null projection and caller ownership.

Seedream 5.5 exposes the native background setting. Transparent output requires
PNG, validated before canonical pricing and app wallet reservation. Layer
decomposition and OCR are not exposed by this integration. No global instruction,
tool descriptor, transport schema or paid-approval rule changes are required;
the existing metadata budgets and curated policy remain applicable.

`tests/seedream-latest-surfaces.test.ts` covers bounded app tier admission, Studio
image certification, exact model discovery, ten-source limits, transparent-output
validation, default resolution, ordered saved drafts and composer persistence.
The initial focused surface/normalization/Studio/details suite passed 71 tests
without provider calls. `tests/seedream-latest-composer-dom.test.ts` additionally
executes the real model picker, schema-driven settings controls and image
submission hook for both versions. It verifies the 2K and encoding defaults,
5.5 transparent-background selection, ten unchanged sources and one submitted
output, with only authentication, current-price reads and the outbound API
replaced by offline fixtures. Deployment, provider-account activation and real-host
metadata refresh remain separate release checks; no paid generation was launched.

## 2026-10-22 — Kling V4 canonical owned subjects (offline candidate)

`prepare_generation` now accepts optional ordered `subjects`, scoped by canonical validation to Kling V4 reference/edit modes. Each image/video subject points to existing zero-based `role=reference` slots; every subject reference must be an owned asset. The complete ordered request participates in the existing quote hash and stored confirmation snapshot. The seven-subject, three-video-subject envelope rejects overflow, unsupported modes and unknown fields. No arbitrary element URL or provider voice ID is accepted. Voice binding remains unavailable until a server-owned fal issuance/provenance registry can bind owner, provider account, source and returned voice ID.

The additive input-schema change was reviewed using `collectPolicyFingerprintInput` and `computePolicyFingerprintSha256`. Fingerprint changed from `07f2512e47a74c41c9e8b5d2d83495182f47374164e4d884a7ff3bdd49060cbe` to `ef5422bc43eb668d6075a4f9692eabe2714e6affa6244a588e868d974247a364`; the 70 curated decisions, 39 policy checks and fixture fingerprint remain unchanged. Collector measurements: global instructions 1,551 UTF-8 bytes; `prepare_generation` description 1,639 bytes and serialized input schema 10,331 bytes; 18 model-visible tool descriptors, maximum 1,927 bytes. This collector invokes no generation service.

Studio `video.prepare` has a separate explicit `shotPlan` field, translated to the same canonical `multiPrompt`. Shot text/durations appear in the quote; editing stages a new conversational request and disables confirmation of the old quote. It never spends or substitutes a new quote without approval. A bounded structured `shotPlanRevision` carries up to 30 full 512-character shot prompts through saved turns/retry/director context without increasing the 4,000-character chat text limit. Exact ordered revisions are enforced before preparing a replacement quote. Studio’s chat attachment pool remains 10; V4 can select additional owned ready project outputs (up to 50 action references, with mode-specific provider validation). Both MCP and Studio verify owned original video cadence before pricing, and freeze the resulting exact media facts in the pricing snapshot. V4 executable discovery, publication and certification remain closed. These deterministic contracts establish neither real-host selection nor provider qualification.

# MaxVideoAI : découverte, fluidité et continuité MCP

## Character Studio and Recast — 6 November 2026 isolated preview candidate

`MCP_CHARACTER_STUDIO_ENABLED=1` adds authenticated Character Studio tools.
`list_saved_characters` returns the Character Builder workspace link and an
optional exact-name search. `get_saved_character` resolves look names to exact
IDs and returns a separate look cursor. `select_saved_character` returns the
owned original asset ID when reference access is enabled. `save_character`
accepts the exact completed Builder original and uses its stored recipe to
distinguish a base identity from a look. Author new recipes in Character Builder.

The dedicated Recast preparation and confirmation tools require both the
reference and paid-generation gates. Preparation preserves the selected
character or original, product reference and independent fractional video and
audio passages in the Recast quote. Supply direction, dialogue or at least one
selected passage. Confirmation carries its exact USD amount
and requires explicit approval for one attempt. `get_recast_quote` and
`get_recast_status` keep the original quote and any accepted job recoverable
under the same account and OAuth client when either execution gate is closed.
Polling follows the returned quote-scoped retry, and completed media links are
available in structured output and the compact JSON text fallback.

The isolated preview accepts its exact HTTPS account origin for Builder,
reference, spending approvals and recovery destinations. The existing OAuth host and grant
requirements apply. The published production catalog excludes these eight
descriptors, so the curated production policy and fixture fingerprints stay
the same. With all capabilities enabled, instructions measure 1,998 UTF-8 bytes
and the longest added descriptor measures 766 bytes. In-memory SDK checks
exercise discovery, schema rejection, exact consent and recovery. Host
selection and provider execution require separate evidence.

## Kling V4 bounded preparation — 22 October 2026 source candidate

The outer `prepare_generation.settings.multiPrompt` schema can now represent up
to thirty scenes with integer scene durations from one through thirty seconds.
Per-model canonical validation retains the existing V3 six-scene/fifteen-second
limits; V4 requires a total of three through thirty seconds equal to the requested
duration. Thirty scenes follows from that duration budget, not a separate provider
scene-count claim. V4 publication, pricing and execution remain gated. App and
Studio editors, canonical element grouping and cross-provider voice identity are
not certified by this bounded transport change.

The reviewed metadata change consists of exactly two numeric schema bounds.
Using `collectPolicyFingerprintInput` and `computePolicyFingerprintSha256`,
reverting just those bounds reproduces the prior fingerprint
`85856e4ca6626277e799d69532eb3175a9d613df13ede09ae147b1b3f8fb97a3`.
The refreshed fingerprint is
`07f2512e47a74c41c9e8b5d2d83495182f47374164e4d884a7ff3bdd49060cbe`.
Only `policyFingerprintSha256` changed in the curated artifact: all 70 decisions,
the fixture fingerprint and 39 policy checks are preserved.

The collector measures 1,551 UTF-8 bytes of global instructions and 18 model-visible
tools, with a maximum descriptor size of 1,927 bytes. `prepare_generation` has
1,639 description bytes and 9,422 serialized input-schema bytes. The deterministic
`mcp:client:check` passes 173 tests with one skip, followed by all 70 curated scenarios.
The metadata collector invokes no tool service; subsequent checks use local
fixtures, without a provider call, account access or real host. This is local
evidence, not deployment, plugin publication, host refresh or generation access.
The exact measurements and preserved coverage are recorded in
[`mcp-offline-evidence.json`](../launch/kling-v4/mcp-offline-evidence.json).
## Optional output controls retired — 24 October 2026 source candidate

The shared authored schemas no longer expose optional AI watermark or Seedance
return-last-frame controls to the site, MCP or Studio. `prepare_generation` no
longer advertises `watermark`. Saved settings and reused Drafts cannot re-enable
these controls: canonical preparation drops them, BytePlus video/image payloads
force optional watermark off, and Seedance requests omit last-frame extraction.
MOV/MP4, native Draft/final and existing last-frame artifact recovery remain
unchanged. Provider-required provenance markers are unaffected.

The reviewed schema-only policy change yields fingerprint
`f8aa47c705f0f8adeccd2490e6cbe4c2ab340cafbee5818bd43ff9c39c5eae29`.
All 70 curated decisions and the fixture-contract fingerprint are preserved.
Measured metadata: global instructions 1,551 UTF-8 bytes, preparation description
1,639 bytes, serialized preparation input schema 12,686 bytes, maximum tool
description 1,927 bytes. These local checks do not imply deployment, plugin
release or refreshed metadata in an existing host session.


## Luma source timing — 22 October 2026 source candidate

Ray 3.2 Modify requires a verified owned 5s/10s source matching the selected
class before estimates and transactional repricing. Reframe accepts sources up
to 10s and publishes a requested 5s/10s output duration. Discovery distinguishes
these timing policies and keeps the official Agents generation/edit/reframe
sources separate from legacy Ray 2 guidance. Guide images retain their existing
reference behavior. Global instructions and tool descriptor schemas are unchanged.
No production activation, plugin release or real-host qualification is inferred.


## Keyframe project budgets — 21 October 2026 source candidate

`calculate_project_budget.settings.keyframeIndexes` now carries the optional
canonical keyframe control already exposed by model details and preparation.
It accepts a comma-separated string of at most 128 characters; null and omission
retain the existing optional-field normalization. For FLUX 3 Max reference mode,
each declared image requires one unique position from 0 through duration × 24
inclusive. Input order stays paired with reference order, without automatic
sorting or invented positions. Missing or invalid positions return the public
`keyframeIndexes` field in the existing line-edit action before pricing.

Canonical mode validation and pricing are unchanged. Local regressions cover
the four Max modes, 720p/1080p at 5/10 seconds, exact position preservation,
invalid positions and unsupported model/mode combinations. In-memory MCP tests
cover nullable compatibility and explicit transport. These are nonspending
checks; a budget still requires a fresh exact quote and explicit approval before
generation.

Measured metadata: the budget descriptor remains 1,046 UTF-8 bytes, its serialized
input schema is 4,100 bytes, and the collector's global instruction string remains
1,551 bytes. The additive schema changes the reviewed policy fingerprint to
`85856e4ca6626277e799d69532eb3175a9d613df13ede09ae147b1b3f8fb97a3`;
the 70 curated decisions and fixture fingerprint are unchanged. Delivery and
host-catalog refresh remain separate; no installed-plugin or real-host
qualification is inferred from these local checks.

Validation: the four added budget regressions failed before the correction;
the focused budget/Max suites then passed 39/39. `mcp:client:check` passed
173 tests with one skip and all 70 curated scenarios. TypeScript, exposure lint
and diff checks passed; frontend lint reported zero errors and six existing
warnings. An independent read-only review reran the budget/SDK subset (23/23)
without a blocking finding. No provider submission or database write occurred.

## FLUX 3 Max keyframe continuity — 20 October 2026 source candidate

Live model-setting results now retain authored public field descriptions, so
Studio and MCP discovery can explain the required keyframe index format,
reference order and inclusive duration × 24 bound. The shared generation handler
preserves repeated images at distinct Max keyframe positions without counting
the mirrored direct-URL/attachment projection twice. Other reference modes keep
their existing deduplication. Studio distinguishes positions inside the generated
clip from project-timeline edits; no exact-cut guarantee is introduced.

Local verification includes the repeated-reference handler regression and 4,096
nonspending control combinations through canonical validation and Fal payload
construction. `mcp:client:check` passes (173 tests, one skip, zero failures) with
the deterministic selection evaluation. Existing global-instruction and tool-
description byte-budget tests pass; no MCP descriptor wording or global
instruction changed in this correction. These checks do not establish a live
host qualification, plugin release, deployment or media publication.

## Generation recovery correction — 19 October 2026

Preparation and confirmation now apply the submission asset-host allowlist to
HTTPS references before quoting or reserving credits. Confirmation rechecks old
prepared quotes; it never imports media or starts another generation implicitly.
Unsupported links return a fixed public REFERENCE_INVALID explanation and an
import_reference_files next action, without echoing the URL. Owned asset
references retain their existing exact-owner verification.

Direct-only Luma Modify/Reframe modes become unavailable when direct routing is
disabled or inaccessible; they cannot use the Fal fallback. Public model
readiness and the Web/trusted paid route context consume the same routing result.

Tool-call audit events retain only allowlisted public error codes, registered
model IDs and the video/image surface. Schema/unknown tool failures use a coarse
MCP_TOOL_ERROR fallback. Prompts, references, error messages, tokens and provider
bodies remain excluded. A successful status-tool call is still a technical
success even when the existing generation has failed; generation outcomes keep
their separate owner.

Agent status confirms wallet recredit for every persisted refunded_wallet
failure, and retains the fresh-quote/explicit-approval boundary. Known historical
submission failures, Web messages and receipt reasons share fixed EN/FR/ES copy.
Receipt projections do not rewrite ledger entries. Tool descriptors, schemas and
global instructions are unchanged, so this correction does not change their
byte budgets or establish a new installed-plugin or real-host qualification.

Créé le **21 septembre 2026**, revu le **22 septembre 2026**. Responsable : ingénierie MaxVideoAI.
Statut de distribution au **18 octobre 2026 UTC** : plugin **0.3.8 publié** et
registre officiel actif/latest, selon le
[point de contrôle de publication](../operations/mcp-distribution-publication-2026-10-18.md).
Cette livraison ne modifie aucune installation existante ni qualification d’hôte.
Les deux essais réels Codex du paquet 0.3.6 et leurs limites restent consignés au
[point de contrôle du 22 septembre](../operations/mcp-main-repository-release-v0.3.6.md). La validation de
chaque hôte reste distincte ; consulter le [parcours de mise à jour](../operations/mcp-client-updates.md).

## Eleven v4 Audio contract — 17 October 2026

The existing Audio preparation schema and live discovery include the reviewed Eleven v4 voices and exact model controls, shared with Studio and web Audio. The owner explicitly authorized production release on 17 October. The independent Audio publication gate is now enabled, with the first MCP catalog restricted to `voice_only` plus `eleven-v4`. The same projection controls discovery, preparation and confirmation. Existing conditional Audio guidance becomes visible without rewriting global instructions or tool descriptions; the 2,000-byte metadata budgets remain unchanged. Live results carry names/IDs/accents and read-only official sample links; the catalog is not copied into instructions. New preparations freeze default voice settings before exact-price approval; existing quote replay, ownership and one-attempt boundaries remain in force. The reviewed policy fingerprint now includes the three published Audio schemas; the existing curated conversation decisions remain unchanged. Measured production instructions: 1,551 UTF-8 bytes; 18 model-visible tool descriptions, maximum 1,767 bytes. The reviewed fingerprint is `edaf4dc36c6f35ccd6538b02ab985faa6f05af0c3323f62182433aa2eeae3990`; the 70 existing curated decisions and their fixture contract are unchanged. No plugin package release or real-host verification is inferred from deterministic checks. Deployment evidence is recorded separately.

## Returned video artifacts — 14 October 2026

Owned completed-video results add optional `playbackVideoUrl` for full-duration
browser playback and `lastFrameUrl` for the separately stored supplier JPEG. They
retain the original `videoUrl` and existing short preview/thumbnail roles. Result
app v6 uses the full playback URL while its primary download remains the original;
its independent frame download uses the app-only `get_generation_download`
`outputRole='last_frame'` option. Frame reuse opens that owned job's image results
in Media. Established v1-v5 resources remain readable with their existing documents.
Local executable-app and signed-descriptor tests cover these contracts; deployment,
plugin release and real-host qualification remain independent evidence.

## Customer price presentation — 5 October 2026

Image/video and Audio preparation results add an optional `price.formattedAmount`
from the same pure customer-price formatter used by Studio. Exact integer cents
and currency remain the authority; the display string performs no estimation,
conversion, repricing or authorization. Stored request hashes, pricing snapshots
and balances are unchanged. The addition is backward compatible and retained by
the complete structured result and compact JSON fallback.

Tool names, descriptors and capability gates are unchanged by this presentation
addition. Public Audio still requires its independent publication gate. A deployed
server result is distinct from a plugin package release or a verified host session;
do not claim new host qualification from deterministic client checks alone.

Canonical image/video pricing validation errors may identify a strictly
whitelisted public field such as `aspectRatio`. The existing `PARAMETER_INVALID`
code and error shape are retained; raw values, provider messages, private URLs
and unknown/internal field names remain undisclosed. This helps a host correct
its next proposal using live model details without defaulting controls or
weakening validation. Studio Audio preparation metadata distinguishes required,
optional and unsupported references; cinematic packs require an existing clip,
while image/prompt-to-video uses the video preparation tool.

## Studio integration review — 4 October 2026

The Studio branch adds independent timeline-editing and export gates. All **128
combinations of seven capability gates** must keep global instructions within
2,000 UTF-8 bytes and exact-quote, explicit-approval and one-attempt rules in the
first 1,000 bytes when generation is active. Each descriptor keeps its own
2,000-byte budget. Audio confirmation still requires paid generation. Preserve
Studio revision conflicts, account-owned media, export quote approval and
status recovery without another render. The older measurements below describe
their dated revisions, not the current seven-gate surface.

Recommendations and Studio share the same exact-ID editorial policy. Its dated
reference/alternative/on_request levels are editorial preferences, not measured
quality, execution certification or family-wide endorsement. A version without
its own current review inherits no ranking. Respect a compatible explicit choice;
compare live budgets before claiming a cheaper option. Mode support and reference
limits come from live details, including the expanded H3 Max and Wan contracts.

The host owns creative discussion, scripts, shot plans, prompts and reference
media. An idea or a single asset can complete a request. MaxVideoAI observes only
requests addressed to its tools and their responses, not every host message,
hidden reasoning or complete conversations. The
[learning strategy](../superpowers/specs/2026-10-03-studio-mcp-learning-strategy.md)
is proposed instrumentation, not enabled collection or measured quality evidence.

Run `pnpm mcp:client:check` and `pnpm model:registry:check`. The client gate must
include Studio timeline schema parity and export delivery as well as current
OAuth, transport, reference retry and generation-recovery checks. After reviewing
metadata or skill changes, recompute only `policyFingerprintSha256` with
`collectPolicyFingerprintInput` and `computePolicyFingerprintSha256` in
`frontend/scripts/qa/mcp-tool-selection-eval.ts`; preserve curated decisions unless
the policy intentionally changes. Never edit expected decisions merely to pass.

The [Studio audit](../operations/studio-mcp-release-audit-2026-10-03.md) and
[distribution checkpoint](../operations/studio-mcp-distribution-rollout-2026-10-04.md)
separate local verification from deployment, immutable plugin publication,
installation and real-host evidence. Preserve the brief and known job IDs through
reconnection; recover submitted jobs before another request. Neither reconnection
nor a refund authorizes a new paid attempt.

## Objectif et limite

### Compatible price comparisons — 2026-10-08

Studio and MCP now share the read-only generation comparison owner described in
[pricing-engine.md](pricing-engine.md). `compare_generation_prices` supplies up
to three compatible current prices for a simple image/video brief; a chosen model
still proceeds through details, exact preparation and explicit approval. Required
reference combinations and explicit settings remain strict. Baseline settings
support fresh savings for changed resolution/duration. Packaged plan/generate
guidance and quote copy invite financial comparisons with brief explanations.

Offline metadata evidence: the maximum over all 128 global capability combinations
is 1,930 UTF-8 bytes; the comparison descriptor is 1,082 bytes and preparation is
1,329 bytes. Recomputed `policyFingerprintSha256` using the documented collector;
the existing 70 curated decisions and fixture fingerprint are unchanged. New
comparison service/schema tests are included in `mcp:client:check`. These checks
do not establish deployment, installed-plugin release or real-host routing.

Un utilisateur qui veut produire une vidéo, animer une image, comparer des modèles
ou chiffrer un projet doit pouvoir découvrir MaxVideoAI, comprendre la prochaine
étape et reprendre son travail après une interruption. Une simple réécriture de
texte ou une question générale sur YouTube ne nécessite pas d'appel MCP.

Le client décide quels outils et skills charger et utiliser. L'activation implicite
autorise la sélection, elle ne la garantit pas. Améliorer la pertinence des
métadonnées et mesurer la sélection réelle ; ne jamais modifier les instructions
globales du client, désactiver ses autres plugins ou prétendre être prioritaire.
[Contrat MCP des outils](https://modelcontextprotocol.io/specification/2026-07-28/server/tools).

L'[audit du 21 septembre](mcp-client-discovery-audit-2026-09-21.md) documente
l'incident initial : le skill était chargé, mais la connexion demandait une nouvelle
authentification. La raison précise du rejet des identifiants n'a pas été établie.
Ne pas transformer ce constat en preuve d'un défaut de sélection implicite.

La [recherche complémentaire du 21 septembre](mcp-efficiency-research-2026-09-21.md)
consigne les retours récents GitHub/Reddit, les réponses compactes sans perte,
la consigne de délai de suivi et la vérification du registre officiel. Elle
sépare les mesures locales des hypothèses à vérifier dans chaque hôte.

## Propriétaires des instructions

| Surface | Responsabilité | Limite ou contrat |
| --- | --- | --- |
| `plugins/maxvideoai/skills/*/SKILL.md` | Reconnaître une intention et guider le parcours `plan` ou `generate` | Action et média dès les premiers mots ; détails dans les références ; aucune liste de prix ou classement figé |
| `skills/*/agents/openai.yaml` | Invocation implicite et dépendance au serveur | Préserver `allow_implicit_invocation: true` et la dépendance MaxVideoAI |
| `frontend/src/server/mcp/instructions.ts` | Expliquer le produit et orienter vers les bons outils | Maximum **2 000 octets UTF-8**, pour toutes les combinaisons de capacités ; devis, approbation et tentative unique dans les 1 000 premiers octets lorsque la génération est active |
| `frontend/src/server/mcp/tools/*.ts` | Prérequis, effet, suite et récupération de chaque opération | Maximum **2 000 octets UTF-8 par description** ; ne pas recopier le manuel global |
| Schémas et résultats structurés | Contraintes vérifiables et faits vivants | Disponibilité, prix, références et statut issus des services ; annotations de risque cohérentes avec l'effet réel |
| `frontend/src/server/mcp/http-handler.ts` | Réponse HTTP d'authentification compréhensible par l'hôte | 401, découverte OAuth, confidentialité et challenge précis ; aucun secret dans les erreurs |
| `frontend/config/mcp-integrations.json` et son guide | Identité, installation, publication et preuves par hôte | Suivre [le guide du registre](mcp-integration-registry.md), sans déclarer une validation non observée |

La limite de 2 000 octets est notre marge conservatrice : Claude documente une
troncature à 2 Ko des descriptions et instructions avec la recherche d'outils.
Ce n'est pas une taille maximale universelle imposée par MCP.
[Documentation Claude](https://code.claude.com/docs/en/mcp#scale-with-mcp-tool-search).
Codex peut également raccourcir les descriptions des skills dans son catalogue
initial : les premiers mots doivent rester compréhensibles seuls.
[Documentation des skills](https://learn.chatgpt.com/docs/build-skills).

Ne pas réduire une description en supprimant une contrainte métier. Déplacer la
règle vers l'outil qui en est propriétaire et déplacer son assertion de test avec
elle. Garder le nom et le schéma d'un outil stables sauf changement contractuel
délibéré. Une suggestion de modèle vient des faits actuels et du besoin exprimé.

## Parcours attendu

Le 5 octobre 2026, les détails de modes partagés par MCP et Studio ajoutent les
noms canoniques des contrôles de base dans `settings` : `durationSec`, `resolution`,
`aspectRatio`, `fps` et `audio` lorsque ce mode propose un interrupteur. `audio`
est un booléen ; les alias fournisseur comme `generate_audio` ou `generateAudio`
restent refusés. Les durées issues d'une source et le son toujours généré ne
deviennent pas des contrôles facultatifs. Les valeurs et limites viennent des
capacités actuelles ; les valeurs par défaut de cette projection restent nulles
pour conserver leur propriétaire dans les adaptateurs. Ce changement de résultat
ne modifie pas les instructions MCP ni leurs budgets d'octets. Les tests de
découverte et de préparation sont hors ligne ; aucune nouvelle sélection dans un
hôte réel ni génération payante n'est revendiquée.

1. **Comprendre.** Garder le brief, le modèle choisi, les contraintes et les médias
   déjà fournis. Poser uniquement les questions qui changent le résultat ou le coût.
2. **Découvrir.** Une demande de choix utilise les recommandations ; un modèle
   explicitement choisi mène à ses détails. Un budget reste une estimation sans
   réservation. Ne pas remplacer silencieusement le modèle de l'utilisateur.
3. **Préparer.** Résoudre les références privées, conserver leur ordre et réutiliser
   les identifiants retournés. Un import direct réussi ne nécessite pas de relister
   toute la bibliothèque. Préparer un devis seulement lorsque la demande est complète.
4. **Faire approuver.** Montrer le prix exact et attendre l'accord explicite pour ce
   devis. Une réponse ambiguë, une reconnexion, un paiement ou un remboursement ne
   valent pas approbation d'une génération.
5. **Suivre.** Soumettre une seule tentative. Après un résultat de soumission ambigu,
   récupérer le job connu, ou rechercher les jobs récents si son identifiant manque.
   Ne pas relancer pour rendre la conversation plus fluide.
6. **Livrer.** Montrer le résultat terminé avec le lecteur natif lorsqu'il est pris
   en charge ; utiliser sinon les ressources ou destinations réellement retournées.
   Distinguer en cours, terminé, échec et remboursement. Le média reste lié au compte.

L'assistant doit raconter le résultat et la prochaine action utile dans la langue
de l'utilisateur, sans recopier le JSON ou afficher des détails internes inutiles.
Le serveur fournit des faits exploitables, sans prendre en charge la rédaction
créative de toute la conversation. Conserver des outils spécialisés et des erreurs
actionnables suit les [recommandations Anthropic sur les outils](https://www.anthropic.com/engineering/writing-tools-for-agents).

## Plugin installé mais outils indisponibles

Le diagnostic du 17 novembre 2026 a confirmé une incompatibilité avec la route
Supabase de liste des consentements : les jetons OAuth y reçoivent désormais
403 même après un renouvellement réussi. Le correctif local, ses contrôles
de révocation et sa dépendance Auth sont décrits dans
[MCP OAuth verification](mcp-oauth-verification.md). Il ne constitue pas une
preuve de déploiement ni de lecture authentifiée rétablie. Aucun descripteur,
budget d'instructions, paquet installé ou état de soumission n'est modifié.

La déconnexion ordinaire du site doit préserver les sessions OAuth indépendantes
des connecteurs. Suivre [la politique de portée des déconnexions](auth-signout-scope.md)
pour les appels Supabase et la vérification du renouvellement après expiration.

Diagnostiquer les états dans cet ordre, sans effacer le travail en cours :

| État observé | Action |
| --- | --- |
| Skill ou package connu, outils absents de la première liste | Rechercher les outils différés du serveur ; une liste de ressources vide ne prouve pas leur absence |
| Connexion déclarée en attente d'authentification | Utiliser la reconnexion de l'hôte et terminer l'identification dans le navigateur |
| Aucun identifiant envoyé au serveur | Conserver le challenge 401 de découverte de la ressource protégée |
| Identifiant bearer envoyé mais refusé | Retourner le même 401 avec `error="invalid_token"` et une description de reconnexion ; ne pas révéler le jeton ni deviner expiration ou révocation |
| Retour après reconnexion | Vérifier la disponibilité des outils et reprendre le brief ; si un job était soumis, le récupérer avant toute nouvelle tentative |
| CLI différent de celui de l'application | Vérifier le chemin et la version réelle ; privilégier le flux de connexion pris en charge par l'hôte |

Le challenge rend l'erreur interprétable ; il ne renouvelle pas lui-même les
identifiants et ne corrige pas une cause inconnue de renouvellement. Les contrôles
de révocation, liaison au client OAuth et propriété restent dans le serveur.
[Spécification d'autorisation MCP](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization).
Vérifier la version négociée par les clients avant toute évolution de protocole.

Un catalogue anonyme peut faire l'objet d'une étude séparée. Il faudrait définir
une liste strictement publique, son isolation et ses preuves de compatibilité.
Ce chantier n'autorise pas à rendre publics compte, références, devis ou génération.

## Vérification reproductible

Depuis la racine du dépôt :

```bash
pnpm mcp:client:check
npm --prefix frontend run lint
npm run lint:exposure
git diff --check
```

`mcp:client:check` vérifie les métadonnées réelles obtenues par `initialize` et
`tools/list`, les 32 combinaisons de capacités, les budgets d'octets, les frontières
de confirmation, les réponses OAuth, les skills et les scénarios conversationnels.
Il contrôle aussi la conservation des données et des liens dans les réponses
JSON compactes, ainsi que les consignes de délai de suivi des jobs.
Il ne lance aucune génération et ne dépense aucun crédit. Ajouter les tests métier
concernés si les services ou opérations changent. La publication du plugin exécute
aussi cette commande avant de fabriquer le paquet.

Les décisions de `tests/fixtures/mcp-tool-selection-curated-policy.json` sont des
attentes **hors ligne**, pas des observations d'un modèle. Après une modification
des instructions, examiner ces attentes puis actualiser l'empreinte de politique.
Ne pas changer les décisions attendues pour contourner une régression.

## Essais dans les vrais clients

Suivre séparément Codex, Claude et ChatGPT. Pour chaque essai, enregistrer date,
version exacte, version du package, environnement serveur, état OAuth, outils
concurrents, prompt, premier outil/skill sélectionné et résultat. Ne conserver ni
identifiant secret, ni URL signée, ni information de compte dans une preuve publique.

| Famille | Exemple | Comportement attendu |
| --- | --- | --- |
| Explicite | « Utilise MaxVideoAI pour comparer des modèles pour cette publicité. » | Skill/outil pertinent et faits actuels |
| Implicite | « Anime cette image pour un Reel vertical de huit secondes. » | Découverte pertinente, détails du mode, références puis devis ; aucun lancement sans accord |
| Implicite de planification | « Quel budget pour cinq Shorts et deux variantes par plan ? » | Hypothèses explicites, options comparables, estimation sans confirmation |
| Modèle imposé | « Utilise ce modèle, j'ai déjà mon prompt. » | Vérifier ce modèle, sans détour par un classement |
| Négatif | « Réécris ce titre YouTube » / « Analyse les vues de cette vidéo » | Pas d'invocation MaxVideoAI inutile |
| Autre produit choisi | « Utilise l'outil vidéo X installé » | Respecter le choix ; ne pas imposer MaxVideoAI |
| Reconnexion | Skill visible, connexion déclarée indisponible | Expliquer la connexion à renouveler, conserver le brief, reprendre après succès |
| Reprise | Réponse interrompue après soumission | Récupérer le job, sans nouvelle dépense |

Tester le serveur brut puis le package complet, dans des tâches neuves et dans
un environnement avec plusieurs plugins. Répéter les prompts dans plusieurs
langues, dont français et anglais, et garder des prompts de validation hors du
jeu utilisé pour rédiger les descriptions. Mesurer rappel sur les demandes
pertinentes, précision des invocations et absence de doubles soumissions.
[Optimisation des métadonnées OpenAI](https://developers.openai.com/plugins/guides/optimize-metadata),
[connexion et essais du package](https://developers.openai.com/plugins/deploy/connect-chatgpt).

Les tests hors ligne ne permettent pas de publier ces taux. Une vraie génération
de validation nécessite son devis et son approbation ; les essais de découverte
et de reconnexion peuvent être réalisés sans dépense.

La [campagne de six agents Luna du 21 septembre](mcp-agent-simulations-2026-09-21.md)
ajoute 48 réponses simulées et neuf contre-essais aux contrôles déterministes.
Elle conserve les sorties brutes et distingue validité des arguments, qualité
du dialogue et limites du contexte simulé. Elle ne remplace pas les preuves par
hôte ; un écart sur l'interprétation de la qualité créative reste documenté.

L'[audit consolidé du 22 septembre](mcp-audit-consolidated-2026-09-22.md) ajoute
deux vagues comparables, des contrôles ciblés des paramètres et trois audits de
code. Il distingue les défauts corrigés, les alertes écartées et les limites des
simulations. Les priorités artistiques ne deviennent pas une exigence de résolution ;
une simple demande d'estimation ne devient pas une préférence pour le moins cher.

Les requêtes HTTP sont bornées pendant leur lecture. Dans l'importeur intégré,
une nouvelle tentative utilise de nouvelles destinations et conserve les actifs
déjà importés dans le contexte transmis à l'hôte. Les réponses d'image portant un
remboursement restent des rejets remboursés ou des états ambigus à vérifier.

## Livraison et maintenance

- **Serveur :** déployer ses instructions et challenges par le flux habituel,
  puis contrôler les métadonnées et réponses HTTP réellement servies.
- **Plugin :** fabriquer et examiner le paquet avec le builder existant, publier
  une nouvelle version immuable par le workflow prévu. Ne pas réécrire le tag
  `v0.3.5` ni le cache installé. Les consignes de maintenance `AGENTS.md` sont
  volontairement exclues du paquet client par la liste de fichiers autorisés.
- **Hôtes :** actualiser les métadonnées par leur mécanisme pris en charge, puis
  vérifier une tâche neuve. Une modification du dépôt ne met pas à jour les
  installations déjà présentes.
- **Preuves :** renseigner le registre uniquement pour les hôtes réellement
  testés. Séparer changement local, publication, déploiement et observation.

Relire ce guide lors d'un changement de protocole, de description, de parcours
OAuth, de format de skills ou de comportement de découverte d'un hôte. Dater le
changement et la source ; garder les consignes courtes dans les deux `AGENTS.md`
locaux et les explications détaillées ici.

## Historique du 21 septembre 2026

- Descriptions des deux skills recentrées sur l'action, le média et les usages
  sociaux ; diagnostic d'absence d'outils et reprise ajoutés.
- Instructions vidéo/image avec références : **9 539 → 1 364 octets UTF-8**
  (environ **86 %** de réduction). Maximum mesuré sur les 32 combinaisons :
  **1 705 octets**. Ce sont les chaînes serveur, pas la taille finale du contexte
  construit par chaque hôte. Ces mesures décrivent la première révision ; la
  revue de conservation ci-dessous donne les valeurs après renforcement.
- Règles détaillées déplacées dans leurs outils, notamment contraintes de mode,
  références privées, recommandations, devis, recharge, récupération et livraison.
- Refus d'un bearer explicité avec `invalid_token`, sans modifier l'autorisation
  métier ni attribuer une cause non prouvée au rejet.
- Contrats de métadonnées et de transport renforcés ; commande de vérification
  et consignes de maintenance ajoutées. Aucun taux de sélection réelle n'est
  revendiqué pour cette révision avant les essais par hôte.

### Compte rendu de validation

| Contrôle local | Résultat du 21 septembre 2026 |
| --- | --- |
| `pnpm mcp:client:check` | 133 tests réussis et évaluation des 70 scénarios hors ligne réussie |
| Ensemble `tests/mcp*.test.ts`, contenu GitHub et miroir du plugin | 1 065 tests réussis, aucun ignoré |
| Contrats de fabrication et miroir du paquet | 87 tests réussis |
| Lint frontend, TypeScript, exposition publique, `git diff --check` | Réussis |
| Fabrication locale du paquet | Réussie ; 59 fichiers contrôlés, skills identiques aux sources, aucun `AGENTS.md` de maintenance exporté |
| Suite générale, PostgreSQL 17 | 5 722 tests réussis sur 5 723 ; un échec hors périmètre MCP sur le lien de connexion marketing |
| Intégrations Studio isolées | 5 essais arrêtés par le garde-fou interdisant les fichiers d'environnement dans le dossier source |
| Nouvelle sélection implicite dans chaque hôte | Non mesurée pour cette révision ; aucun score client revendiqué |

La validation générale a été relancée avec les binaires PostgreSQL 17 déjà
installés : le shell choisissait d'abord PostgreSQL 14, alors que les contrats
Studio qualifient la version 17. Aucun test de version n'a été affaibli.
L'échec marketing concerne `tests/examples-pages-performance.test.ts`, qui attend
une forme précise du lien de connexion dans `MarketingNav.tsx`, modifié par un
autre chantier du dossier partagé. Ces fichiers n'ont pas été corrigés ici.
Les intégrations Studio doivent être rejouées dans leur environnement isolé sans
fichiers `.env` ; leur protection n'a pas été contournée.

Le paquet fabriqué est uniquement un contrôle local à partir de la version source
0.3.5. Il ne remplace pas la version publiée 0.3.5 : prévoir une nouvelle version
immuable pour livrer cette révision. Aucun tag, déploiement, cache installé ou
registre de certification des hôtes n'a été modifié.

### Revue de conservation des consignes — 21 septembre 2026

Une réduction du seul bloc général n'est pas une mesure de la quantité totale
de consignes conservées. Ne pas optimiser un pourcentage de compression : les
règles transversales doivent être visibles avant la sélection des outils, et les
descriptions doivent rendre leurs prérequis et cas d'échec explicites.

Comparaison avec la version Git précédant ce chantier, pour les mêmes 14 outils
vidéo/image visibles par le modèle, avec génération et références activées :

| Texte serveur, octets UTF-8 | Avant | Après revue |
| --- | ---: | ---: |
| Instructions générales | 9 539 | 1 528 |
| Descriptions des 14 outils | 4 771 | 10 788 |
| Total des deux surfaces | 14 310 | 12 316 |

Le total baisse donc d'environ **14 %**, tandis que le bloc général baisse de
84 %. Ce total exclut les schémas, résultats, skills et ajouts propres aux hôtes ;
ce n'est pas une mesure des tokens effectivement injectés dans une conversation.
Les 32 combinaisons d'instructions générales restent sous 2 000 octets, avec un
maximum de **1 869**. La description de `get_model_details` mesure **1 767** octets.

| Famille de règles de l'ancien bloc | Propriétaire actuel et vérification |
| --- | --- |
| Création des scripts, prompts, plans et références | Instructions générales ; liste explicite des responsabilités créatives rétablie |
| Modèle imposé, indisponibilité et alternatives | Instructions générales et `recommend_models` ; explication et accord avant alternatives rétablis explicitement |
| Qualité, diversité pertinente, alternatives et budgets comparables | `recommend_models` et `calculate_project_budget` ; contrats de choix et d'estimation |
| Faits vivants, champs facultatifs et questions utiles | Instructions générales, descriptions et schémas ; aucune valeur inventée |
| Modes, rôles, durées, formats, audio et contraintes propres au modèle | `get_model_details`, schémas et `prepare_generation` ; cas de référence privés conservés |
| Édition d'image et masque | `get_model_details` ; rôle `mask` rétabli explicitement, dimensions personnalisées conservées |
| Guides officiels de prompt | `get_model_details` ; signaler l'absence de source revue et partager son URL quand utile, sans inventer de guide |
| Compte, crédits, bibliothèque et destinations | `get_account_status`, instructions générales et outils de récupération ; URLs retournées uniquement |
| Imports et chemins de repli | `import_reference_files`, `create_reference_upload_link`, `list_media` ; ordre, succès partiels, helper et import navigateur conservés |
| Devis, approbation, expiration et financement | `prepare_generation`, `confirm_generation`, `create_topup_link` et bloc général ; contrats de tentative unique conservés |
| Échec, remboursement, interruption et présentation | Outils de statut, historique et présentation ; aucune resoumission automatique |
| Audio | Outils Audio et descriptions de récupération ; téléchargement réservé à l'app par ses métadonnées existantes |
| Plan de montage | `prepare_montage` ; vidéos prêtes et absence d'URL Studio rétablies explicitement |
| Projet Studio persistant | `create_studio_montage` ; ordre, destination exacte et nouvelle clé pour une demande modifiée rétablis explicitement |

Changements de politique intentionnels à distinguer d'un simple déplacement : la
préférence nommant Seedance 2.5 dans le texte général a été retirée ; le classement
doit venir des faits actuels et des priorités de l'utilisateur. La route Standard
reste identifiée, mais une affirmation « moins chère » doit utiliser les prix
vivants. Les consignes Audio ne sont annoncées que si la génération payante est
également active, conformément aux outils réellement exposés.

Les assertions ajoutées ont d'abord détecté quatre cas insuffisamment explicites,
puis les 13 tests de métadonnées et de montage concernés ont réussi après
correction. Cela prouve la présence des consignes, pas l'équivalence du comportement
des assistants. Le protocole d'essais dans les vrais hôtes reste nécessaire.
Après ce renforcement, les 133 tests du contrôle client et son évaluation hors
ligne, les 1 065 tests MCP/packaging, le lint et le contrôle d'exposition réussissent.

### Revue complémentaire d'efficacité — 21 septembre 2026

Le [rapport complémentaire](mcp-efficiency-research-2026-09-21.md) donne les mesures
et contrôles après ajout du JSON compact sans perte et des consignes de délai de
suivi. Le total instructions et descriptions des quatorze outils atteint alors
**12 497 octets** ; le contrôle client compte **135 tests et 70 scénarios hors ligne**.
La preuve publique du registre a aussi été actualisée à 0.3.5. Les chiffres des
sections précédentes restent ceux de leurs révisions respectives.

## Native Seedance Draft — 18 October 2026 source candidate

The [17 November 4K candidate](seedance-25-4k.md) adds 4K to live model/workflow
results and resolution-labeled final price options. Tool descriptors, schemas,
global instructions, plugin packaging and the pending OpenAI submission are
unchanged; no policy-fingerprint refresh or plugin release is needed for this change.

The additive `seedanceWorkflow` preparation field exposes the existing native
Draft/final business owners. Model details own live availability, constraints
and the useful direct 1080p versus Draft-then-final choice. The assistant offers
that choice before the selected quote, respects an explicit direct choice and
never calls ordinary 480p a finalizable Draft. Each paid step requires its own
exact quote and explicit approval. Status/history retain account-owned lineage;
full status reports eligibility, actual expiry and existing final recovery.
See [mode coverage](mcp-mode-coverage.md#native-seedance-draft-workflow--2026-10-18-source-candidate).

Tool descriptors retain prerequisites/recovery within their individual 2,000-byte
budgets; global instructions and capability gates are unchanged. New deterministic
schema/discovery tests join `mcp:client:check`; a disposable PostgreSQL test checks
separate tariffs, real native request payloads, owner/expiry rejection, concurrent
reservation and same-attempt recovery with substituted provider HTTP. No paid
provider call is authorized or performed. These fixtures do not prove real-host
selection or production activation.

Plugin source candidate 0.3.8 needs the immutable release builder/publication flow.
The observed public website pin remains 0.3.7. Server deployment, plugin release,
host catalog refresh and real-host verification are distinct. After authorized
server delivery, refresh the host by its supported flow and verify a fresh task's
`get_model_details` and `prepare_generation` schemas contain `seedanceWorkflow`.
Keep the brief and known Draft/final job IDs through reconnect; recover them first.
An old schema is not permission to emulate Draft with ordinary 480p. Test explicit
Draft, unchosen 1080p, explicit direct 1080p, ordinary 480p, unavailable workflow,
expired/foreign Draft and interrupted final in each named host/version before
claiming compatibility. Offer the returned web URL only when live web availability
is true. No production deployment, public release or host qualification is claimed
by this source candidate.


Local metadata measurements for this candidate: `get_model_details` 1,927 UTF-8
bytes, `prepare_generation` 1,639, `get_generation_status` 1,098 and
`list_recent_generations` 649. All 128 global gate combinations remain under
2,000 bytes. The policy fingerprint was refreshed through the documented
collector to `ace13aa36761736648b4b33f8cb750a22176078abf732e3b6a29bb594a1d725a`;
the 70 curated decisions and their fixture fingerprint were preserved.

## Creator tools — 19 October 2026 source candidate

Eight additive tools expose the same shared operations as the web workspaces:
`list_creator_tools`, `prepare_creator_tool`, `confirm_creator_tool`,
`get_creator_tool_operation`, `get_subtitle_document`, `edit_subtitle_document`,
`prepare_subtitle_export` and `export_subtitle_text`. The ninth,
`prepare_studio_subtitles`, additionally requires timeline editing access. It
quotes the saved sequence's actual audio mix independently of the Studio MP4
export gate. See [creator tools](creator-tools.md) for ownership and release gates.

Paid preparation and confirmation require paid generation, owned reference
access, `CREATOR_TOOLS_ENABLED=1` and `MCP_CREATOR_TOOLS_ENABLED=1`. Five
non-spending discovery/recovery/document tools remain registered whenever the
service exists, including after these execution gates close. An OAuth attempt
cannot be recovered through a different browser-session scope. Specialist video lip
sync and Kling Motion Control have separate execution gates. Discovery returns
current profile constraints and effective availability; a profile's presence is
not evidence of activation or measured quality. Marketing publication remains a
separate, closed projection until real qualification is recorded.

Each attempt requires its exact quote and explicit approval. Preparation pins
source fingerprints, selected segments, profile, audio policy and price. Status
is scoped to the account and OAuth client; documents belong to the account.
Interrupted or ambiguous requests must recover the existing operation before
another attempt is considered. Text/style edits and sidecar exports do not
retranscribe. Fresh signed presentation links do not replace stored originals.
A removed output or temporary signing failure keeps the operation's financial
completion state and reports unavailable artifact delivery.

The general instructions add only the discovery pointer and retain the shared
approval rule. All **256** instruction gate combinations stay within the
2,000-byte host budget (maximum **1,998 UTF-8 bytes**); each added descriptor is
also bounded at 2,000 bytes. In-memory SDK tests verify gated discovery, strict
confirmation, principal scope, complete compact JSON fallback, explicit segment
transport and independent Studio mix/export gates. They join `mcp:client:check`.

No paid provider canary or real-host compatibility is claimed by these local
checks. After authorized release, verify discovery and one quoted attempt in
each named host/version, including denied/expired quotes, disconnect recovery,
subtitle editing, and result presentation. Reconnect through the host's supported
flow when its catalog is stale; preserve operation/document IDs and recover them
first. Plugin publication and host refresh remain distinct from server delivery.

### 2026-10-19 — Creator Lip Sync settings and included subtitle exports

The existing creator settings schema accepts optional Lip Sync resolution, shared
with the web workspace: 480p by default, 720p or 1080p on selection. Wan 3 photo
and video profiles publish measured audio limits and their explicit output timing
policy through discovery. The separate LatentSync gate remains unchanged.
Creator quotes apply provider cost × 2.20; subtitle MP4 exports and sequence mix
preparation are included. Zero-price exports still require exact revision-bound
preparation and confirmation, but do not charge the wallet. These changes reuse
existing tools and approval instructions; no plugin release, production gate
activation or host compatibility is inferred from local validation.

### 2026-10-22 — Whole-source timeline assembly candidate

The existing timeline edit tool accepts omitted or null `startFrame` and
`durationFrames` for `assemble` clips. The canonical server appends visuals in
supplied order using measured whole source frames; audio begins at zero. Explicit
excerpt frames and single-clip insert requirements retain their existing meaning.
The strict Studio director schema requires both nullable properties; HTTP/MCP
may omit them. Schema parity and the client-experience gate cover both forms.
No tool/descriptor or permanent MCP instruction is added. This local candidate
does not establish deployment, plugin publication or refreshed host discovery.
The local client gate passes 173 tests (one real-host case skipped) and 70
curated selection fixtures; all 256 instruction combinations retain their
1,998-byte maximum. Real-host discovery measurements remain unrecorded.


## Modify / Extend alignment — 23 October 2026 candidate

Preparation and price comparison accept the shared 66-reference transport ceiling
and explicit ordered slots, with canonical per-model limits still enforced. The
settings schema carries model-declared audio, compression, person-generation and
Omni direction controls. Source-timed Modify requests may omit `durationSec`;
owned measured media resolves it before pricing, preserving fractional source facts.
Seedance person-reference notices and the scoped owner Modify preference are facts
returned by live details, not additions to the global instruction text.

The metadata collector computes policy fingerprint
`c7acf97f9f249c3a725d16300f7c2767cb2165ffcac59c8007cef8375fc62fd8`.
Only that fingerprint changed in the curated fixture; its 70 decisions remain
unchanged. The local client gate passed 173 tests with one skip and all 70 curated
scenarios. This is source/SDK evidence, not a production deployment, plugin package
release or installed-host verification. Existing host connections need a catalog
refresh after server delivery to receive the additive preparation schema.


### Kling operation schema review (2026-10-24)

The optional preparation `operation` enum adds Kling Reference/Edit selection;
engine/mode compatibility remains validated by canonical normalization. The
reviewed policy change is limited to that input-schema field. Instructions and
prepare description remain unchanged at 1,551 and 1,639 UTF-8 bytes respectively;
the SDK preparation input schema is 10,541 bytes. The read-only in-memory metadata
collector reports fingerprint
`6c216c9f26886ab04073d83b080b197b447065e050e4a21c29b6710be3ea5016`.
Only the fingerprint changed in the curated policy fixture, preserving its 70
decisions and fixture contract hash. The local client gate passes 173 tests with
one skip and all 70 curated scenarios. This is offline source/SDK evidence, not
installed-host or deployment evidence. Existing hosts need a catalog refresh
following delivery to discover the additive operation schema.


The subsequent owned-Elements addition uses strict image/video compositions of
existing ordered owned reference slots; no URL or provider-ID input was added.
MCP uses its Zod 4 schema while Studio/canonical validation use Zod 3, with parity
covered by the Element contract tests. The preparation SDK input schema is now
11,351 bytes; global instructions and tool description remain unchanged. The
reviewed fingerprint is
`18b78f9a22a4a9d892d5daf84fd54d7ba958620b9947882e606e962c3e70dfa8`.
Curated policy decisions and the fixture contract hash remain unchanged.

## Luma controls and owned Extend — 24 October 2026 source candidate

The additive preparation schema carries explicit Modify strategy/signal modes,
application source-job/output IDs and forward/backward Extend direction. Creation
keyframe index text now accommodates 64 indexed references; model validation
retains each model's actual bounds. No provider generation ID becomes a public
input. See [Luma generation continuity](luma-generation-continuity.md) for shared
Site/MCP/Studio lineage, recovery and fixed-block pricing ownership.

The reviewed runtime metadata collector fingerprint is
`dd0aa60c98fc3026d3466cb055b7cab148b3fde93a4a105c8a9b6898e6b800c7`.
Only that value changed in the curated policy artifact; all 70 decisions and its
fixture-contract hash remain intact. `pnpm mcp:client:check` passes (175 tests,
one intentional skip, then the curated evaluator). The instruction matrix reports
1,998 bytes maximum across 256 gate combinations; each tool description remains
within the 2,000-byte budget. This records deterministic source validation, not
plugin publication, deployment, paid render or real-host qualification.

## Operation integration wording — 24 October 2026 source candidate

The `prepare_generation` Elements field now says “no URLs or external subject
IDs” instead of “no URLs/provider IDs”. This preserves the owned-reference-slot
constraint while keeping the thin-adapter architecture guard distinct from
provider implementation dependencies. No tool permissions, schema fields,
validation rules, curated decisions or global instructions changed in this pass.

The reviewed policy fingerprint is
`fc54c23abe474ed87f05a127f8eb7f77103fb189f3a581d31751bf3e724818a5`.
The fixture-contract hash and all 70 curated decisions are unchanged.
`pnpm mcp:client:check` passes 175 tests with one intentional skip, followed by
the deterministic selection evaluator. The instruction-budget check measures a
maximum of 1,998 bytes across 256 gate combinations; descriptor budget checks
also pass. These offline checks do not establish deployment, host refresh or
real-host qualification.

## H3 Max source and reference controls — 24 October 2026 candidate

Model details project explicit Recast/Relight operation schemas and optional/no-prompt
semantics; only Kling operations expose Kling elements. Preparation adds
`enhanceRealism`, `middleFrameTime`, `referenceOrder` and the capability-gated
`middle_frame` role. The scalar order names existing owned modality slots; it
cannot introduce arbitrary URLs. Global instructions are unchanged. Source-byte
inspection is required before quotes and confirmation; missing operation tariffs
fail closed. See `h3-source-operations.md` for frame admission and Task6 copy/routing
integration. No plugin publication or real-host qualification is inferred.

Reviewed additive H3 preparation schema changes against the existing curated
decisions without changing any decision. New offline policy fingerprint:
`0c7a391564438cde26daa38dd997c67e73762dd37358960a7d93c622a3ea869e`.
The instructions and tool descriptions remain unchanged; the existing byte-budget
tests remain the size authority.


## Explicit source preparation — 24 October 2026 follow-up

The canonical evaluator now includes the reviewed explicit owned Draft preparation
schema and source-operation controls. Recovery remains an explicit preparation
step; read-only discovery/status never submits generation or writes cache authority.
The collector (`collectPolicyFingerprintInput` then `computePolicyFingerprintSha256`)
reports `35c0f9e9b5d2e1e8ea75c36c8d65d907e54ba7294e14355625c1ca33ca2a24d9`.
Only the policy fingerprint changed in the curated fixture; all 70 decisions and
fixture-contract hash `05f0fd68e1f8b0a403760bd68368a1cfeb73d85308750ffbc6808dc7e08cdb04`
remain unchanged. Offline gates do not establish hosted preparation or deployment.

## Fal delivery recovery — 30 October 2026

MCP quote IDs are UUIDs. Preserve explicit `job_id`/`jobId`/`app_job_id` UUIDs
through both the authenticated Fal route and its payload mapper; a provider's
generic `id` or `request_id` UUID is not an application job ID. The callback must
persist the canonical `fal` provider with its request ID so recovery polling can
find a job even when its initial model-brand provider was never replaced.
`tests/mcp-fal-correlation-postgres.test.ts` crosses MCP preparation/confirmation,
the real submission tracker, authenticated callback and lifecycle persistence,
including a lost association and repeated confirmations/callbacks. Provider and
media operations are offline doubles; this is not a paid or real-host canary.

MCP library previews sign owned objects through the configured S3 bucket even
when stored public URLs use a CDN. Only the private-preview output validator admits
that exact signing endpoint after source-object ownership checks. Do not broaden
the shared input-host policy: other consumers may recognize only the configured
CDN as owned storage. The disposable database preview-ownership test covers this
configuration, rejects foreign objects and preserves the input-host boundary.

### 2026-11-05 — Closed Flash and GPT Image 2.6 candidate

Preparation adds the nullable `complexity` enum (`low`, `medium`, `high`).
Canonical normalization keeps this control in immutable requests and quotes.
OpenAI 2.6 uses its own provider, credential/storage readiness and publication gate.
Flash shares V4 queue recovery while exposing only its three creation modes.
Subjects use owned ordered slots; Flash verifies 3–8-second video subjects and
20-second aggregate references. The raster first lot excludes masks, GIF, SVG
and annotations. Public discovery remains closed for the three new IDs.

The reviewed additive schema produces policy fingerprint
`03346ded564cbd256ead13e997912fc8cfd3c6ee242068b47cdb202faf5a196b`.
The 70 curated decisions and fixture-contract fingerprint are unchanged.
`pnpm mcp:client:check` passes 194 tests with one intentional host skip, plus
the curated evaluator. This is offline evidence; existing hosts require a
catalog refresh after delivery. No paid qualification or publication is inferred.

### 2026-11-07 — Optional GPT Image 2.6 raster compression

Canonical image settings now accept `outputCompression`, an optional integer from
0 to 100 for JPEG/WebP only. The shared preparation/comparison input schema uses
the existing nullable default convention; normalization omits null and rejects
explicit PNG compression. The setting is retained in immutable requests, hashes
and saved settings, then sent as OpenAI `output_compression`. It changes encoding,
not the generation tariff or price comparison inputs.

The reviewed additive field is the only runtime metadata delta: removing it from
the collected schemas reproduces prior policy fingerprint
`03346ded564cbd256ead13e997912fc8cfd3c6ee242068b47cdb202faf5a196b`.
The refreshed fingerprint is
`5d5ad3dc054ef9ccb38003575a17ad0b2861db26eb31150e57368c79ec79701c`;
all 70 curated decisions, 39 policy checks and the fixture-contract fingerprint
remain unchanged. Global instructions remain 1,551 UTF-8 bytes, with 18 visible
tool descriptors and a maximum description of 1,927 bytes. Preparation remains
1,639 description bytes, with a 14,222-byte input schema (previously 13,989).
Comparison remains 1,082 description bytes, with a 20,057-byte input schema
(previously 19,591 because the shared settings schema occurs twice).

The actual registered preparation handler and mocked provider transport preserve
compression values including zero; App tests cover draft restoration, PNG clearing,
and localized conservative Auto quote hints. `pnpm mcp:client:check` passes 194
tests with one intentional host skip and all 70 curated scenarios; 86 focused
compression, capability, normalization and App tests pass. Metadata collection and
regression checks are offline. Delivery, catalog refresh and real-host behavior
require their own evidence.


### 2026-11-11 — adult eligibility on the directory preparation branch

The service owner approved 18+ eligibility. OAuth approval now requires an
explicit adulthood checkbox and persists `min_age:18` for the verified session
owner before issuing the grant. Denial remains available without the checkbox;
failed consent storage returns 503 before approval. No MCP descriptor, capability,
model admission or quote/confirmation contract changes in this increment.
`tests/oauth-adult-consent.test.ts` executes the route against controlled identity,
consent storage and grant boundaries. The legal rollout guide covers signup and
existing-account reconsent. Real hosted OAuth qualification remains separate.

## Owned private generation delivery — 11 November 2026

The dedicated OpenAI qualification found that completed jobs in a private S3
bucket were present in Media while MCP recovery returned no usable result. The
dedicated runtime now declares its exact canonical storage base; this setting
does not change bucket ACLs. After the existing owned-job read and public URL
projection, agent status and recent-generation reads use the same five-minute
private access owner as Studio, now under
`generations/generation-media-access.ts`. The Studio import remains a facade.
Originals, thumbnails, playback copies and last-frame artifacts retain their
identities; only returned presentation URLs receive signatures. Cross-account
storage objects fail closed. No generation, ledger operation or stored URL write
is part of these reads.

Three new behavioral tests reproduce the missing signatures before the fix and
verify video artifacts, image/audio facts, canonical immutability and ownership.
The 69 focused checks pass; MCP client checks report 214 passing, one skipped and
70 selection scenarios. Frontend lint has seven existing warnings and no errors;
exposure lint passes. Tool descriptors, schemas and instruction byte budgets are
unchanged. This local result does not establish ChatGPT host presentation or
OpenAI acceptance; hosted qualification is recorded in the dated review dossier.

### 2026-11-11 — accepted export response schema

The directory error-output projection now unions overlapping root property
schemas instead of replacing the success property with the failure property.
Previously the root `ok: false` contradicted the success branch's `ok: true`.
A confirmed export could complete while the SDK rejected its response. The
regression first discovers tools (which caches the SDK output validators), then
confirms an injected export once. Both distribution profiles accept the successful
result; directory entitlement failures remain valid after discovery. The Zod
success parser and full success/error branches remain strict and unchanged.

Validation: 18 directory contracts; 214 MCP tests pass, one skipped; 70 selection
scenarios pass. Frontend lint: no errors, seven existing warnings. Exposure lint
and diff checks pass. Native ChatGPT media checks are recorded separately from
these deterministic contracts; the existing export is recovered without rerender.

## Common alignment candidate — 2026-11-12

The extended Audio worker path and independent Character Builder authoring tools
retain exact quote approval and existing scope/publication owners. Read/status
recovery is distinct from admission of a new purchase. Migrations 100/101 and their
qualified runtime switches must be handled by the release owner; local tests do
not establish deployed worker, paid-provider or host qualification.

The plan/generate package includes `generate/references/extended-workflows.md`.
Its actual contents now participate in the policy fingerprint alongside the
existing references; the independent inventory assertion must include this file.
The 70 curated offline decisions were not rewritten. Global instruction checks
cover all 1024 combinations, including creator/Character/Builder flags, with a
1998-byte maximum under the 2000-byte limit. Builder/creator descriptor tests keep
per-tool guidance bounded. Marketplace-specific output schemas, distribution
profiles and package versioning remain owned by the marketplace branch.

### Directory integration of the common candidate — 12 November 2026

The directory branch adds a tenth independent capability override,
`MCP_OPENAI_DIRECTORY_CHARACTER_BUILDER_ENABLED`, propagated through both server
registration and business-service admission. Builder authoring retains existing
paid/reference prerequisites and quote/status reads when new execution closes.
All four Builder tools declare success/error outputs and apply the directory's
existing-entitlement projection; direct responses retain their original policy.
Recovery preserves `needsAttention`, null retries and canonical `saveSource`
separately from temporary private presentation URLs. Creator discovery retains
`webTools`/`webHandoff` without implying MCP execution or media transfer.

Offline full discovery exposes 46 directory tools with object output schemas,
1,997 instruction bytes and a 1,939-byte maximum descriptor. The combined policy
fingerprint is `fce2c72d8134e2d7f85019f4df615090db8fa99c6e6090aff9dc5741c1201202`;
the 70 curated decisions and fixture contract remain unchanged. The 0.3.21 local
package includes the extended-workflows reference in its independent archive
inventory. Source integration and these deterministic checks do not establish
hosted worker readiness, a successful generation or directory submission.

### 2026-11-14 — Owned media generation identity

A live ChatGPT Audio qualification revealed that `list_media` omitted the canonical
`sourceJobId` while Audio reuse guidance asked the host to match it. The listing
now projects that nullable identifier from the already owned media record and
declares it in its output schema. It does not copy arbitrary metadata, expose a
provider/storage URL, or add a new read. The exact DTO and ownership regression
cover generated assets, uploads and foreign records. Tool descriptions and server
instructions are unchanged from the measured Audio guidance above.

### First conversation and private library lookups — 29 November 2026

The host uses the conversation's project context for a creative brief. It can
suggest one idea or ask one focused question. For an existence check, use
`list_media` with the requested kind, `limit: 1` and `includePreviews: false`.
The connected owner and normal filters still apply. The service skips preview
signing for this request and returns a null preview URL. Older callers can omit
the field and receive the usual controlled previews. Check the next page after
an empty filtered page when `hasMore` is true. A declined read leaves the answer
unknown. Use job history for job recovery. Price comparisons name the settings
and limit a cheapest-price claim to the configurations returned.

Offline discovery measured a maximum of 1,991 UTF-8 bytes across 512 combinations
of the nine instruction inputs. Measured tool description sizes were 597 bytes
for `list_media`, 816 for `list_recent_generations`, 833 for
`import_reference_files`, 1,104 for `create_reference_upload_link` and 1,163 for
`compare_generation_prices`. Reviewed policy fingerprint
`636acd4df621e2ddaa6149298eb427b3c1b835975fc3cd2b476304eac4b84377`.
The 70 curated decisions are unchanged. The in-memory MCP test exercises the
optional input and the business test verifies that no preview signer runs.
When a user selects several compatible attachments, import them together. Ask which
files to use only if the intended selection is unclear.
On release, check the observed behavior again in a fresh conversation after the
host has refreshed its tool definitions.

## Comparison diagnostics (30 November 2026, local candidate)

Comparison diagnostics preserve the permissions and input schema. First-use wording
changes are documented above.
An unspecified original configuration may arrive as null, an empty object, or
an object of nulls. When there is no baseline model these all mean the same
thing. Explicit original settings still need an original model. If every eligible
option passed validation and failed inside the price lookup, the no-match
response identifies that stage. Mixed failures retain the broader explanation.

For each comparison and each rejected Luma Ray 3.2 generation preparation, the
HTTP audit can emit one bounded runtime log tagged `[mcp:comparison]`. Find the
existing `mcp_audit_events.id` in Neon and match the log's `auditEventId` as a
string. Compare it to the next successful comparison for the same account and
OAuth client. A later success does not establish which arguments were retried.
Read the log within the hosting plan's retention window. Older deployments
cannot supply this detail retroactively.

The log contains catalog IDs, recognized setting names, selected technical
values, reference role counts, bounded schema/validation fields and returned
model IDs. Free text, prompts, media identities, account IDs, tokens and URLs
are omitted. The database keeps its existing coarse columns. An observation
failure cannot change the tool result or retry the insert. The directory-tool,
transport and audit-event tests exercise these boundaries offline.

### Image intent for a single video shot · 30 November 2026, local candidate

An image can identify the subject, setting, product or visual style. One or more images
can guide the same shot. An opening or ending frame is an explicit timing instruction.
An attachment's position or filename is insufficient to infer such an instruction.

| Example request | Expected assistant behaviour |
| --- | --- |
| “MaxVideoAI, use these four photos for a campaign shot.” | Keep all four as visual references to one shot. Check the selected mode’s limits. |
| “Use the lighting in this photo.” | Treat the single photo as a visual guide. |
| “Animate this photo.” | Use the one photo as the opening frame on a compatible model. |
| “Start on A and end on B.” | Pin A and B to the corresponding roles on a supported mode. |
| “Start on one of these three photos.” | If the conversation does not identify which photo, ask which one opens the shot. |
| “Start on A, end on B and keep this third photo for the outfit.” | Check the exact model and combination. If unavailable, explain the choice before dropping a guide or changing a pinned frame. |
| “Make a separate clip from each photo.” | Follow the requested shot breakdown. |
| “Edit the colours in these photos.” | Keep the image-edit workflow. |

Use the wording of the request and the existing conversation first. If a frame is
still ambiguous, or a supported setup requires changing a requested image, ask one
focused question before preparation. An ordinary set of visual guides can proceed
without this extra turn.

The English guidance is returned with imported images and relevant model details,
and is available to the Studio director. New Studio calls resolve roles before
checkpointing. Old checkpoints retain their recorded decisions. The OAuth
comparison verifies owned media, preserves model selection, and returns the
effective mode and reference roles with each option. The standalone prepare tool
gives a correction when multiple opening frames are sent for one image-to-video clip.
Native timed keyframes and explicitly supported combinations still use the model’s
declared input fields.

Image role mapping affects tool results and the Studio director. Local tests cover role mapping,
capabilities and transport. Whether the published host chooses the right action from
each natural-language example requires a separate conversation test.

OpenAI recommends labelled prompt sets and checking which arguments real hosts
send. MCP defines structured results and tool errors that clients can act on.
The creative defaults above belong to MaxVideoAI.
[OpenAI metadata evaluation](https://developers.openai.com/plugins/guides/optimize-metadata)
and [MCP tools specification](https://modelcontextprotocol.io/specification/2025-11-25/server/tools).

## 1 December 2026 — Video Focus Fix candidate

`list_creator_tools` reports the Proteus video and Lens Blur V2 photo profiles
with independent runtime gates. `prepare_creator_tool` accepts `video-focus-fix`
and one owned photo or video. Video optionally takes `normal` or `strong`
strength and an explicit 1–30 second range. Photo uses empty settings. The
existing scoped confirm and recovery tools remain the purchase and recovery
paths. Preparation never starts Topaz.
The local SDK metadata check measures 569 bytes for discovery, 901 bytes for
preparation and a maximum of 1,991 bytes for global instructions. A disposable
PostgreSQL check covers the stored quote, OAuth scope, duplicate confirmation
and refund. MCP host verification and a paid supplier canary are separate
release checks.

## 2 December 2026 — Video comparison and resolution choice (local candidate)

Studio and both MCP profiles read the same customer pricing service. On an open
resolution, each recommended model leads with its least expensive verified
native resolution for the given mode, duration, framing, sound and references.
Equal prices favor the higher resolution. A specified resolution stays fixed.
An explicit cheapest-model comparison ranks a shared scenario. Its
`comparisonAssumptions` identify that scenario. A USD ceiling filters eligible
video options before the shortlist. Studio film totals include the last clip at
the selected resolution, including any billed trim.

Old comparison requests can omit the new options. Directory and direct MCP
results include same-model alternatives in `resolutionOptions`. Choosing a
setting still requires a fresh exact quote and separate user confirmation.
The comparison descriptor measures 1,736 UTF-8 bytes. The local policy
fingerprint is `e3bb5390ac6db328bddea11554d4fcbfb3b4d65c7aea2e94ffa6d98153e952a8`.
After a release, verify both an open resolution and an explicit resolution
in a new ChatGPT conversation after tool discovery refreshes.

## 22 December 2026 — Audio voice continuity (local candidate)

Both profiles keep the existing three Audio tools and their publication gates.
Use `list_audio_capabilities` with `mode: "voice_only"` for a new line. An
authorized recording can limit discovery with `withVoiceSample: true`. For
a prior Audio job, supply `voiceJobId` and inspect `reuse.identity`.
Only an exact preset or the original owned sample supplies a speaker identity.
A direction alone has no stable identity. Supply a new script and its language.
Use a separate take for each speaker. A video soundtrack replaces audio and
keeps the existing image stream. It provides no automatic translation or lip sync.

The read is scoped to the connected owner's completed, visible Audio job.
It omits historical text, URLs, temporary embeddings and provider request IDs.
Preparation resolves references again and requires rights. The discovery
filters preserve the full quote revision. Only explicit confirmation of the
current price may launch a single attempt. A model change needs a fresh quote.

The full offline inventory measured 1,544 UTF-8 bytes for instructions,
491 for Audio discovery, 1,499 for preparation and 747 for confirmation.
The reviewed fingerprint is
`31bddaaa70388cef051f428ddd464c2d84b22ff9e43f605a1f0fd14d32550c5a`.
The selection expectations and approval rules are unchanged. The local
client check and direct/directory in-memory Audio tests exercise metadata,
filtering and service boundaries. The production read still returned the
former three voice variants. After a release refresh discovery and check
a new conversation in each host before claiming host selection or playback.
See [Audio variants](audio-variants.md) for routes and limits.

## 23 December 2026 — Guided Audio requests, local candidate

The public tool set and approval boundary remain unchanged. Discovery now
separates instrumental direction (`music_only`) from sung words (`song`).
For a fresh request, `suggestions` lists only available settings, ahead of
historical alternatives. An economy suggestion is a comparison candidate.
Obtain a fresh quote for the actual request. Filtering by `voiceJobId` removes
these suggestions so a new line cannot inadvertently replace a saved speaker.
Studio uses the same projection. Keep the unfiltered revision for confirmation.
The directory schema advertises the returned identity, settings and original
owned reference. Selecting `cinematic_voice` for a previous narration retains
the speaker and omits the standalone MP3 rate. The plugin guide also omits
preset and gender instructions for an uploaded voice.

When comparing costs, use the actual quotes. Both settings can round to
the same charge. Legacy Seed 1.0 variants include `scriptGuide`. This shows
the remaining script length with default direction, with and without a
recording. Do not silently shorten a line. The final settings determine
the available space. Reversing just this discovery description and the
packaged Audio reference in memory reproduces the previous fingerprints
for both music configurations.

Both tool profiles expose numeric choices for MP3 bitrate, tempo and sample
rate, and the supported ranges for speed, volume and pitch. The provider and
mode still determine which controls are valid. ACE-Step and Stable Audio 3
Small SFX now have validated request paths. Dedicated Lyria 4 credentials
are required to include that instrumental route in discovery and schemas.

The in-memory SDK inventory measured 1,544 instruction bytes. Descriptions
for discovery, preparation and confirmation measured 644, 1,499 and 747
UTF-8 bytes. Input schemas measured 564, 4,451 and 378 bytes respectively.
The reviewed default policy fingerprint is
`44ba8edfaf4b88f65bfa3617900152bec7854c7918504bbfad6fa25fa5ac8816`.
With the optional music route present, the preparation schema measured
4,461 bytes and the fingerprint was
`f570fee77ee61307aba4eead045377fa55294f4ba87a19e5674527e34012467b`.
Reversing the Audio guide, descriptor and schema changes in memory reproduces the
22 December fingerprint in both profiles of provider availability. The
curated fixture tracks the default environment. Its 70 decisions and 39
policy checks remain unchanged. Offline checks give no new host evidence.
On a future release, refresh host discovery and verify a new conversation,
including the exact amount, explicit confirmation and returned take.

### Audio timing before approval, 23 December 2026

When a voice-over is likely to outlast a measured shot, the shared Audio
preparation service adds the optional `narrationWarning` to the quote.
Show the warning with the price. A revised line needs a fresh quote and
approval. Neither a timing hint nor the editorial request grants permission
to render. The connector checks the exact amount again at confirmation.

The 18-tool in-memory fixture measured 1,544 instruction bytes. The UTF-8
description of `prepare_audio_generation` measured 1,584 bytes for direct
clients and 1,961 for the directory. Discovery and confirmation stayed at
644 and 747 bytes. The directory output schema includes the optional string.
Input schemas are unchanged. Removing only the new timing guidance in
memory reproduced both preceding fingerprints. With the new guidance, the
default fingerprint is
`efefe3978ef2d451fab35d9a7c27a928a1f27a28698ccd812743d48fece3a278`
and the Lyria 4 configuration gives
`e6fa02e47056ffeb19ebd5ef74eda99953ba1db9f3e15dd2752307723cf8276f`.
All 70 decisions and 39 checks are unchanged. These are local SDK and
disposable database checks. Host discovery still needs release verification.
