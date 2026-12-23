# Storyboard workspace

`frontend/src/components/tools/StoryboardWorkspace.tsx` is the route controller
for `/app/tools/storyboard`. Its outer auth boundary keys the stateful workspace
by confirmed account id or guest. Account changes discard the previous brief,
references, selected history, results, notices and request lifetime before the
next account renders. A token refresh for the same account preserves that state. While initial auth is
unresolved, the outer boundary renders the existing loading shell before mounting
pricing hooks; account resolution must not issue a second set of three estimates.

## Storyboard Studio and the guest example (23 December 2026)

The public guide lives at `/tools/storyboard`. Its High Tide images are
illustrations. `storyboard-example.ts` owns both the six published directions
and the 4/6/8-shot variants in the editor. `storyboard-examples.ts` separately
links to published films with their original prompts and reference images.
Only those exact watch pages link back to this study.

`?example=high-tide` loads an editable example. The local timed reader plays
the stills over 6, 10 or 15 seconds. Playback and editing the example do not
start a job. On an explicit login, `useStoryboardGuestDraft` stages only
validated brief text and settings for one-time continuation. A private job
link requires authentication. The guest cannot load history or estimate a
generation against another account.

## Owned asynchronous actions

`storyboard/_hooks/useStoryboardAccountScope.ts` captures the current bearer token,
abort signal and `isCurrent()` guard for each action. Tokens remain transient;
they never enter browser storage or cache keys. History, uploads, generation,
included Kling first frames, hiding the included job and Save to Library use this
context. Later generation/hide steps and upload dispatch after local preparation
recapture the current token for that same account, so refresh does not pin an
expired token to the whole workflow. Check ownership after asynchronous boundaries and before secondary
requests, storage writes, state updates and notices. Aborting a browser request
does not cancel a generation already accepted by the server; its output remains
in the original account's history.

`useStoryboardRecentOutputs` additionally uses a request sequence, so an older
refresh cannot overwrite a newer response or its loading/error state. Its
account-bound capture function stays stable during token refresh.

The existing pricing hook still owns generation/edit estimates and tariff
revision refresh. It is remounted by the account boundary, and its obsolete
effects cannot apply prices to the next account. The auth modal is a presentational
component under `_components/StoryboardAuthModal.tsx`.

## Provider and billing

Storyboard Studio sends boards, edits and the optional bundled opening image to GPT Image
2.6 Sunburst through the direct OpenAI Images provider. The optional HD opening,
four-shot board and annotated HD board use 2048 × 1152 or the transposed size.
Six and eight-shot image-only sheets use 1920 × 800 or 3840 × 1600, transposed
in portrait. The generation quote and request both use the same template and
output size. The video format remains 16:9 or 9:16 independently of the sheet. The estimate and reservation both use the active
native tariff cell and the Storyboarder product rule with the historical customer
price as a floor. OpenAI's published output component is the pre-generation
supplier estimate. Prompt and reference input tokens are recorded from the
provider response when available.

The existing internal Storyboarder product and `kling` bundle keys remain
stable. No cost assumption about available OpenAI credits enters the tariff.
The bundle estimate includes both image operations in one wallet reservation. The
frame's job ID derives from its paid, completed parent. The child uses the
parent's exact original in its first reference slot and retains the included
payment status throughout direct-provider completion and recovery. When an
image response is ambiguous, the open workspace checks the owned job for its
result for a bounded interval. Recovery reads use the original job ID.

## References

`useStoryboardReferences` owns one upload identity and abort controller per slot.
Removing, replacing or selecting a library image retires that slot's upload.
Completion and failure both revalidate identity, including inside deferred React
state updates. Preparation also revalidates before dispatch, so a removed file
cannot start an upload after compression. Retiring one slot does not cancel
other slots. Unmount retires outstanding uploads and releases local blob previews.

The original remains the generation input. Only the first board slot accepts a
pinned bundled template. The server verifies owned originals against storage
before preparing their signed URLs. A historical Storyboard image can also be
read from its completed, owned job if the original output projection is absent.
For edits, the verified original dimensions determine the historical price floor.

## Grids, shot timing and review

`frontend/lib/storyboard-grid.ts` owns all cell coordinates. Read left to
right, top to bottom. Landscape has two rows, portrait has two columns. The
default `visual` layout asks for equal, full-bleed stills. The optional
`annotated` layout retains the existing space for notes. Older boards without
a visual marker retain this layout. Regenerate the six visual masks with
`pnpm --prefix frontend exec tsx scripts/prepare-storyboard-grids.ts`.
The pinned template is a structural reference. A generated divider may
deviate from it. Check the original before editing across a shifted divider.

`storyboard-timing.ts` stores absolute boundaries in seconds at 0.1 second
precision. The two endpoints are fixed. Four, six and eight panels span 6, 10
and 15 seconds respectively. Numbered dialogue lines can target a panel.
Unnumbered lines start at the second panel. The original image prompt records
the timings, directions, fallback framing and sound cues so history, revisions
and the video composer can reconstruct the same shot plan.

The public example and private draft use `storyboard-prompt-preview.ts` to
exercise the same mapping as an actual render. The editor always offers a
timed text prompt. Every reference-mode shot points to a table cell, with its
range, action and optional sound. Opening-only clips use a written sequence.
There is no native multi-shot field or additional video mode. The full prompt
fits 2,400 characters. It reserves room for every timing and up to 520
characters of sound, then shortens long visual directions. Review abbreviated
lines before sending. Timing is direction for the model, not an exact edit list.

`useStoryboardReview` keeps local timing changes and free-text revisions per
version and destination while browsing the last 30 edited boards in the mounted
account. A draft can override a suggestion only for its exact base prompt.
Selecting another version never hands off a revised prompt with the wrong
image. Local review changes are transient. The account history stores the
rendered version and its shot plan. A reload cannot restore unsent manual video
edits.

## Corrections and longer scenes

`storyboardOperation` carries a parent job and either an edit (optionally with
a sorted set of one-based panel numbers) or a continuation. The server verifies
the completed, visible, owned original and compatible geometry before charging.
A projected output tombstone takes precedence over any legacy image. The
board’s first-frame child cannot serve as its parent. A continuation uses the
template first and the previous board second, leaving room for three other
images. A pending fourth reference blocks generation until removed. The prompt
asks to pick up after the bottom-right frame while retaining cast and setting.

`storyboardSequence` in the settings snapshot is derived by the server.
It records the root, previous job, ordinal, cumulative start time and optional
revision link and selected panels. Only this bounded projection accompanies
recent board outputs. A revision occupies the same time range. A continuation
starts at the end of the selected version. Video prompts start at zero on each
board. Each clip still needs its own review, generation and subsequent edit.
The history owner pages records and can look up an earlier board by job ID.

`storyboard-lineage.ts` follows only the exact previous job IDs through
the selected version. The local scene reader is available when the loaded
history contains a complete chain of image-only boards starting at zero.
It accepts different shot counts and aspect ratios. It adds each board’s
start time to its local cuts and reads one sheet at a time. A different
branch, a later revision, a gap in history or a timing mismatch cannot
silently substitute or shorten the sequence.

`storyboard-panel-patch.ts` decodes the verified original and copies only the
chosen rectangles from the full-size provider image. The delivered PNG and
thumbnail share this patched source. The editor accepts a shared instruction or individual shot
directions. Explicit directions replace only selected shot lines in the new
image prompt, the history projection, Milo context and timed video prompt.
The upstream model can redraw an entire
sheet internally, so an edit uses the existing complete edit quote regardless
of panel count. The original remains in history. Direct-provider recovery keeps
the parent job ID, byte digest, dimensions and selected cells. It rechecks the
original and reuses the received replacement on retry. An unavailable or
changed original blocks publication of the unpatched provider result.

For Milo chat ownership and proposal review see [Milo workflow chats](milo-workflow-chats.md#storyboard-studio).

## Browser storage and generator handoff

The workspace uses account-suffixed browser keys:

- `maxvideoai.storyboard.klingFirstFrames.v1:<userId>` in local storage;
- `maxvideoai.storyboard.generatorHandoff.v1:<userId>` in session storage.

The video workspace consumes and removes only its own handoff, using its confirmed
storage scope. Ownerless historical entries are deliberately not adopted. They
are not deleted or migrated into an arbitrary account; saved boards and included
frames remain available through the server's owned history. The first-frame
storage helper retains an unscoped compatibility signature for existing utility
callers; the authenticated workspace always supplies the account id.

## Video destinations

`frontend/lib/storyboard-destinations.ts` owns the import allowlist. Seedance
and Kling reference modes receive the original board in `image_urls`.
HappyWan and Wan 3 use `reference_image_urls`. Only the listed Kling modes
accept the separate opening alongside a board. `kling-v4-5-preview` instead
opens I2V with just the HD original in `image_url` and written directions.
It requires an opening that belongs to the selected board. Keep it outside
the 15 published reference destinations. An unrecognized engine, mode or field is
rejected before the video composer can change.

`storyboard-generator-handoff.ts` builds the same prompt that the editor
previews. It keeps all shot numbers, reserves space for speech and includes
the latest edit instructions. The account-scoped handoff carries originals,
never thumbnail URLs. A video requires a separate quote and explicit launch.
The two legacy destination aliases still resolve to their original engines.

When the user or Milo edits a prompt, the video review keeps it by version and
destination in account-scoped React state. Moving a cut updates the two adjacent
bracketed times when every original line opening is present and in order.
An edited heading or an unstructured prompt leaves the text untouched and
disables the sliders until the user restores the suggested version. Time
ranges elsewhere, such as a spoken line, are never rewritten.

The sound checkbox is initialized from the existing dialogue policy. Its
explicit value goes to both Milo and the video draft for destinations with
an audio switch. Kling 4.0, 4.0 Flash and 4.5 Preview use sound direction in
the prompt and have no audio switch.

## Verification

- `tests/storyboard-studio-browser.test.ts` exercises the React editor in
  Chromium and WebKit with local media and synthetic API responses. It covers
  selective suggestions, timing, edits, handoff and a return to a previous board.
- `tests/storyboard-grid-timing.test.ts` checks mask geometry and restores the
  full timeline, shot sounds and revisions on every supported destination.
- `tests/storyboard-milo.test.ts` checks both chats and the server guide.
- `tests/storyboard-panel-patch.test.ts` compares actual output pixels.
- `tests/storyboard-panel-edit-postgres.test.ts` checks original ownership,
  failure and recovery with a disposable PG17 and local provider doubles.
- `tests/storyboard-video-destinations.test.ts` exercises the effective workspace
  fields, formats and timings against the runtime catalogue, including the
  opening-only method and invalid engine/field pairings.
- `tests/storyboard-account-lifecycle.test.ts`: actual controller, hooks and API
  adapters with controlled host auth/transport; A → B, logout, late history,
  uploads, edits, board/first-frame recovery, saves and same-user token refresh.
- `tests/storyboard-openai-pricing-postgres.test.ts`: public estimate, wallet
  reservation, historical floors and included-parent validation using PG17.
- `tests/storyboard-openai-reference-postgres.test.ts`: original ownership,
  storage metadata and historical projection fallback.
- `tests/storyboard-reference-upload-lifecycle.test.ts`: remove, replace,
  response inversion, stale failures, library selection and late preparation.
- `tests/storyboard-kling-first-frame-storage.test.ts`: original matching,
  malformed values and rejection of ownerless/foreign entries for an account.
- `tests/workspace-shared-video-intent-dom.test.ts`: actual video import hook
  rejects ownerless/foreign handoffs and applies its account's handoff.
- Existing Storyboard pricing, handoff, copy, templates and architecture contracts
  remain part of validation. No production provider generation is needed for these
  regression tests.
