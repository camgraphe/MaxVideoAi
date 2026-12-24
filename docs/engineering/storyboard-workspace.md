# Storyboard workspace

`frontend/src/components/tools/StoryboardWorkspace.tsx` is the route controller
for `/app/tools/storyboard`. Its outer auth boundary keys the stateful workspace
by confirmed account id or guest. Account changes discard the previous brief,
references, selected history, results, notices and request lifetime before the
next account renders. A token refresh for the same account preserves that state. While initial auth is
unresolved, the outer boundary renders the existing loading shell before mounting
pricing hooks. Account resolution must not request the same prices twice.

## Storyboard Maker and the guest example (24 December 2026)

The public guide lives at `/tools/storyboard`. Its High Tide images are
illustrations. `storyboard-example.ts` owns both the six published directions
and the 4/6/8-shot variants in the editor. `storyboard-examples.ts` separately
links to published films with their original prompts and reference images.
The second example, Quick Draw, cuts between two positions in a duel across
two four-shot boards. It has a separate shot list, dialogue and local clock.
The High Tide reader links its changed cut points and optional rescue edit
to the editor. The switch replaces shots 3 and 5 on the same board. The
localized directions, image, prompt, clean download and Create handoff must
agree. The two example versions are prepared illustrations. No provider
call or debit occurs when a visitor compares them. An original scene,
changed visual directions or a user reference retires the example image.
`scripts/prepare-storyboard-examples.ts` in the frontend prepares the alternate
example grids. Both editors and the clean download use `storyboardSampleSheet`.
Only those exact watch pages link back to this study.

A fresh workspace opens one Milo thread and an empty numbered grid. The
author can send a sentence immediately. Duration, shot count and aspect
ratio already have defaults. The small example preview uses public stills
only. Viewing it in the welcome message never adds an image to the brief
or to Milo's references. The title edits the name directly. History and
New storyboard remain separate actions in the toolbar.

The localized page explains the same sequence as the editor. Its
`#storyboard-pricing` answer points to the live editor quote and illustrates
the combined selection of shots 3 and 5. Keep amounts out of authored copy.
The answer uses a link-only citation because `#storyboard-to-video` already
owns the update date and WebPage schema for this URL. The three visible
steps also supply HowTo. The localized action names are checked against the
workspace messages in `tests/tools-public-answers.test.ts`.

The controls and menu use the same shell and assistant components as Create. An explicit
`?example=high-tide` loads the example. Adding `&revision=rescue&film=45`
opens all three six-panel boards. The guide links each chapter to its
starting position with `&board=1`, `&board=2` or `&board=3`. These selectors
are local to the example film and never select an account job. The three
locations have distinct art direction. Add `&orientation=portrait` for
the vertical version. Landscape sources use `--landscape-sheets`.
For portrait use `--portrait-sheets opening.png pair.png wide-fifth.png key.png gate.png four.png eight.png`.
The source art is composed for each grid, with the two replacement stills
side by side. The script checks aspect ratio before resizing a complete sheet.
It never extracts the center of a landscape image to fill a phone frame.
The initial two-shot demonstration is followed by a single new angle on
the rescue. The fifth shot shows both people boarding the train in context.
Each pass uses the same compositor as the app. A lossless WebP retains
the four unchanged frames byte for byte after decoding.
All current grids use the same versioned file prefix in both orientations.
Bump it and prepare fresh sheets when changing the physical layout. A stale
optimized image with a different grid can otherwise span several panels in
one thumbnail. Verify the served aspect ratios for all responsive candidates.
The public hero uses the cinematic still only as its initial cover. On Play,
seek, frame selection or a sample retouch, `StoryboardSampleFrame` reads
the exact same sheet and cell as the strip. Its full 16:9 picture stays clear
of the headline, even at phone widths. A layout change must keep the controls
under the pointer as the poster switches to this reader.
Only the pinned local illustrations may use the 3 MiB allowance in the
Milo demonstration reader. The 16 MiB shared perception limit still applies.
Local playback uses the actual cut positions. Browsing, retiming or comparing
the illustrated edits never calls a generation endpoint. On an explicit login, `useStoryboardGuestDraft` stages only
validated brief text and settings for one-time continuation. A nonempty
unsent message may also carry validated shot numbers. The restored draft
still requires an explicit send. It cannot reopen a paid action. The login
listener captures the current script after changes to lines or cut points.
It never serializes a media URL, access token or executable request. A private job
link requires authentication. The guest cannot load history or estimate a
generation against another account.

On phones, an empty project begins with the conversation and basic
settings. Tapping a shot keeps the grid in place. The toolbar identifies
the current target with a shortcut back to Milo and a separate clear
control. Playback and cut handles sit directly below the pictures. The
settings follow the timeline once a reference is present. Focus scrolling
respects the app bars. Two or three linked boards and the film player fit
on one row when there are no other navigation actions. The smallest screens
keep each board's name and time range and hide the three chapter thumbnails
to preserve the width of every shot. The film play button keeps its full
localized accessible name when the screen shows only the icon and duration.
Keep the actual navigation in the browser fixture to verify pointer
hit targets and prices in the usable viewport. In particular, keep the
transparent quality picker within its label in WebKit. At 320 by 640,
check the approval action, message input, estimate and bottom navigation
together. The loading shell cannot assume the orientation or number of frames.

The shared viewer fits each complete frame into the space left by the
controls. Its caption area reserves the tallest direction while exposing
only the active one. A short landscape phone puts the controls beside the
frame. The film dialog sits inside the sequence navigation in the DOM.
Limit tab styles to direct children of the navigation and its track.
Test the painted segment as well as the touch target. An empty span
inside a flex button can collapse to zero width while taps still succeed.

## Owned asynchronous actions

`storyboard/_hooks/useStoryboardAccountScope.ts` captures the current bearer token,
abort signal and `isCurrent()` guard for each action. Tokens remain transient;
they never enter browser storage or cache keys. History, uploads, generation, script writes, explicit
crop exports and Save to Library use this context. Upload dispatch after
local preparation recaptures the current token for that same account. Check ownership after asynchronous boundaries and before secondary
requests, storage writes, state updates and notices. Aborting a browser request
does not cancel a generation already accepted by the server; its output remains
in the original account's history.

`useStoryboardRecentOutputs` additionally uses a request sequence, so an older
refresh cannot overwrite a newer response or its loading/error state. Its
account-bound capture function stays stable during token refresh. A private
`?job=` link from Activity, or browser Back after exporting, checks the first
18 boards and then the exact owned job if needed. The editor consumes the
selector once and reports a missing board without substituting a sibling.

The existing pricing hook still owns generation/edit estimates and tariff
revision refresh. It is remounted by the account boundary, and its obsolete
effects cannot apply prices to the next account. The auth modal is a presentational
component under `_components/StoryboardAuthModal.tsx`. A guest can see
the estimates. The request sends only image settings, geometry and counts.
An estimate for a future edit never becomes a binding snapshot for a
specific output. Select a saved original to quote its actual dimensions.
Moving a cut, updating the audio script or changing destination costs nothing
in the editor. Milo retains its own existing status and approval flow.

## Provider and billing

Storyboard Maker sends boards and edits to GPT Image 2.6 Sunburst
through the direct OpenAI Images provider. A new board always requests
one image. Choosing the destination cannot add an opening generation.
The visible choices Standard, Detail and Ultra map to the existing internal
tier keys `hd`, `4k` and `ultra`. Detail and Ultra use the same dimensions,
with different provider quality settings. The pricing disclosure shows
sheet and individual frame sizes. The sheet ratio depends on the shot count,
while the film stays 16:9 or 9:16. Quote and generation use the same size.

| Format and shots | Standard sheet | Detail or Ultra sheet | Standard / Detail single shot |
| --- | --- | --- | --- |
| 16:9 · 4 | 2048 × 1152 | 3840 × 2160 | 1024 × 576 / 1920 × 1080 |
| 16:9 · 6 | 1536 × 1296 | 2560 × 2160 | 768 × 432 / 1280 × 720 |
| 16:9 · 8 | 1152 × 1296 | 2304 × 2592 | 576 × 324 / 1152 × 648 |
| 9:16 · 4 | 1152 × 2048 | 2160 × 3840 | 576 × 1024 / 1080 × 1920 |
| 9:16 · 6 | 1296 × 1536 | 2160 × 2560 | 432 × 768 / 720 × 1280 |
| 9:16 · 8 | 1296 × 1152 | 2592 × 2304 | 324 × 576 / 648 × 1152 |

The estimate and reservation both use the active
native tariff cell and the Storyboarder product rule with the historical customer
price as a floor. OpenAI's published output component is the pre-generation
supplier estimate. Prompt and reference input tokens are recorded from the
provider response when available.

The existing internal Storyboarder product and historical `kling` bundle
keys remain stable for receipts and recovery. No cost assumption about
available OpenAI credits enters the tariff. New requests send board metadata
without a bundled video target. Older included first frames retain their
payment status through provider completion and recovery. When an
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
Whole-sheet edits retain the historical price floor for the verified
original. For grouped replacements, the compatibility floor takes the
highest historical band among the selected group and its smaller subsets,
capped at the full sheet's band. This prevents a square two-shot replacement
from costing more than a three-shot strip because of the old aspect bands.
Only the actual replacement raster enters the native output tariff.
Show the three board quotes and the first two retouch rates independently.
Do not wait for an alternative quality before showing the active rate.
These estimates never authorize edits of an unowned image.
The historical comparison needs no new calls. Each path uses one full
original as a continuity reference and the existing commercial edit policy.

## Grids, shot timing and review

`frontend/lib/storyboard-grid.ts` owns all cell coordinates. Read left to
right, top to bottom. All new landscape shots use two columns with 2, 3 or
4 rows. Portrait shots use two rows with 2, 3 or 4 columns. This keeps
each shot at exactly 16:9 or 9:16 without exceeding reference constraints.
Three 16:9 frames in each of two rows would create an 8:3 sheet that fails
Kling 4 reference preflight. Eight phone shots yield a slightly horizontal
9:8 sheet and eight wide shots make a vertical 8:9 sheet. Always read
metadata and native dimensions, including in the retouch path and opening
crop. Height alone cannot identify the film format. Prior 5:12 and 12:5
sheets retain their original two columns and two rows respectively.
Every viewer, video prompt, edit and export needs the same per-sheet map,
including a series spanning both layouts. The preview displays the full
cell. Its desktop monitor follows the playhead when the canvas has room.
Narrow and tall canvases use that space for the complete grid instead.
Shot captions lead with the action when the direction also names a camera
angle. The full direction remains available in Milo. Cut labels stay outside the
image. The `visual` layout creates equal full-bleed stills for all new boards. Retain the `annotated` geometry for reading
and editing historical boards without a visual marker. Regenerate the six visual masks with
`pnpm --prefix frontend exec tsx scripts/prepare-storyboard-grids.ts`.
Prepare the public example using `scripts/prepare-storyboard-examples.ts`
with `--portrait-sheets` or `--landscape-sheets`. Supply the complete
opening sheet, the paired edit, the wider version of shot five, the next two sheets and optionally
the four- and eight-shot variants. The script checks the authored aspect
ratio and runs the same retouch compositor as the editor. Both orientations
have their own wide shots and staging. Thumbnails and full-screen playback
share the same panel positions as the downloaded reference.
The blank board and mobile diagram use those same rows and columns. Keep
the export action unavailable until a brief, a direction, an audio cue or
a real board exists. Before the first image, `StoryboardDraftStage` keeps
one grid in place through blank, selected and written states. Cells show
numbers and authored directions. Reserve a separate area underneath for
the current direction, audio cue and time range. Default camera vocabulary
belongs to generation and must never populate blank cells.
Authored shot descriptions and dialogue remain in the script and in Milo. The default shot plan gives movements and two-person
exchanges enough space. Explicit angles and shot sizes have priority.
The pinned template is a structural reference. A generated divider may
deviate from it. Check the original before editing across a shifted divider.

`storyboard-timing.ts` stores absolute boundaries at 0.1 second precision.
Each board has a separate whole-second duration from 2 through 45 seconds,
subject to the destination's supported range. The default is ten seconds.
Four, six and eight panels are independent of duration. Retiming scales the
last deliberate boundary positions, preserves the exact endpoints and
keeps at least 0.2 s per shot. Changing panel count keeps the authored
directions and cues for shared shots, including a return to a larger grid.
Drag a cut with the pointer or use the arrow keys to change both adjacent
ranges. Tapping the divider or pressing Enter reveals the same 0.1 s steps
used in Dialogue. The buttons stay in place as the cut moves. Escape returns
focus to the selected divider. On a small screen two of the 24 px handles
can overlap. Resolve the closest actual cut with the pointer coordinate,
including when a touch browser moves focus after the pointer is released.
Timing presets redistribute the same duration.
`useStoryboardPlayback` reads the selected board with its own local clock.
`useStoryboardUndo` groups pointer drags and consecutive typing. Undo
affects creative settings and preserves output history and receipts.

The internal plan can read the legacy timing and sound lines.
`storyboard-image-prompt.ts` removes all application clocks from the image
request and keeps dialogue and sound cues off the default clean sheet.
Editing controls,
shot numbers and the playback clock live outside the stills. User-written
visual directions remain text for the image model. A generated image still
needs inspection for unwanted lettering or a misplaced cut.

The prompt in the Milo thread and `Export to Create` share `storyboardVideoCut`.
Each line identifies one panel by number, row and column, plus its time,
action and optional sound. Opening-only clips use a written sequence.
Create receives one prompt with the standard reference or image mode.
The timing is guidance and the video model can interpret the cuts.
Shorten visual directions before sacrificing time labels or spoken words.
When exact cues exceed the 2,400-character transfer budget the editor keeps
the full text for saving and copying and routes the user back to editing.
An individually authored prompt and its suggested base each allow 12,000
characters in the private script.

## Saving and reopening a script

`frontend/lib/storyboard-script.ts` validates the name, cuts, cues, audio
preference, target, planned board count, resolution and optional revised text.
A null cue inherits an earlier line. Silence overrides previous speech.
Each image creation or revision stores an immutable initial script separately
in `settings_snapshot.storyboardScript`. The original image prompt and
provider receipt remain unchanged by subsequent script saves.

`useStoryboardReview` tracks unsaved edits by version, model and opening
choice in a bounded in-memory map under the account boundary. `Save script`,
Cmd/Ctrl+S or exporting with saving enabled calls
`PUT /api/tools/storyboard/script`. The server verifies the completed owned
original, the shot count, support for the reviewed duration and the expected version.
Only `settings_snapshot.storyboardReview` changes. Concurrent saves return
409 and preserve the local draft. The user can choose to export their copy
without overwriting a newer one. A matching saved version skips the write.
The owned Storyboard reader projects the latest valid script and version.
A refreshed board can then restore the selected destination, exact timing,
dialogue and the reviewed prompt. Unsent changes stay in the mounted editor.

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
board. The signed-in history owner pages records. Reopening an older film
can resolve two missing ancestors by exact owned job ID. A missing,
retired or unrelated parent cannot be silently replaced by another take.

`storyboard-lineage.ts` follows only the exact previous job IDs through
the selected version. The local scene reader is available when the loaded
history contains a complete chain of image-only boards starting at zero.
It accepts different shot counts and aspect ratios. It adds each board’s
start time to its local cuts and reads one sheet at a time. A different
branch, a later revision, a gap in history or a timing mismatch cannot
silently substitute or shorten the sequence.

## Selected image edits

`useStoryboardSelection` owns the target of Milo's next turn. A click on a
cell, its caption, a timed prompt row or a timeline segment selects the
same shot. A normal click on another shot replaces the selection. Clicking
the sole selected shot again or choosing Whole story clears the target.
Playback, seeking and keyboard transport never move the conversation's target.
The composer keeps both unsent text and a visible target with live timing.
Manual text, dialogue and image corrections open only by explicit action.
The plus and check controls or a modifier click group shots on owned images.
The price follows the selected group. A draft's one- and two-shot examples
stay fixed when the user asks Milo to plan multiple empty shots.

The edit draft belongs to the mounted board version. The desk tracks
one instruction per exact selection and a separate one for the full
sheet. Switching selections retains drafts without submitting hidden
directions. The same filtered set goes to the image request and Milo.
The latter receives the active common instruction as `editor.pendingEdit`
on saved boards only. It describes a proposed change to the reference.
Widen framing fills an editable request to step back. There is no request,
render or debit on that click. On confirmation, the unmodified preset
also updates recognizable shot-size labels on their timed lines. The
existing instruction limit takes priority over an automatic label. Longer
directions stay intact with the camera request in the revision notes.
The retouch action sends the quoted selection with `cut.savedScript` so
the image and its prompt use one clock.

A new board is one image operation. The inspector's first two retouch
prices refer to totals for one or two selected cells. Expand the strip to
compare larger selections. Only an owned, completed board can turn a quote
into an edit. Submission uses the same price entry as the action button.

For native visual grids, `storyboard-retouch.ts` packs one to four selected
frames into one smaller raster. The server independently derives its size
from the verified original and the sorted shot numbers before any reservation.
The estimate needs only dimensions, frame count and selection count. The
request and the completed job retain the full sheet dimensions.
`storyboardPricingSize` projects the same provider raster for the quote and
the reservation. A 2560 × 2160 six-shot board requests 1280 × 720 for one
frame and 1280 × 1440 for two. The provider receives one request with the
original as a visual reference, the requested changes and an explicit map
from source cells to output positions. The archived shot plan remains complete.
Five or more shots, annotated layouts, older or unexpected sizes and requests
without the explicit selection option retain the full-sheet operation.

`storyboard-panel-patch.ts` decodes the verified original and writes only
the selected rectangles. For a compact response it checks the returned
dimensions, isolates each replacement before resampling and preserves thin
dark dividers detected across the grid. The delivered PNG, renditions and
thumbnail share this patched source. Individual directions replace the
selected shot lines in the edit, history, Milo context and timed video prompt.
The original remains in history. Direct-provider recovery pins the parent job
ID, byte digest, original dimensions, selected cells and optional output
layout. It rechecks the original and reuses the received replacement on
retry. An unavailable or changed original blocks publication of the unpatched
provider result.

For Milo chat ownership and proposal review see [Milo workflow chats](milo-workflow-chats.md#storyboard-maker).

## Browser storage and generator handoff

The workspace uses account-suffixed browser keys.

- `maxvideoai.storyboard.klingFirstFrames.v1:<userId>` in local storage.
- `maxvideoai.storyboard.generatorHandoff.v1:<userId>` in session storage.

The video workspace consumes and removes only its own handoff, using its confirmed
storage scope. Ownerless historical entries are deliberately not adopted. They
are not deleted or migrated into an arbitrary account; saved boards and included
frames remain available through the server's owned history. The first-frame
storage helper retains an unscoped compatibility signature for existing utility
callers; the authenticated workspace always supplies the account id.

For `High Tide` only, `:anon` can carry an exact published illustration
into Create for inspection. `sampleFromHandoff` pins the origin, shape, shot
count, clock and URL and refuses private fields. `useWorkspaceStoryboardSample`
imports the same published file through the normal upload and validation
pipeline once the user is signed in. Guest preview has no media ID.
`getWorkspaceReferenceReadiness` holds the quote until the reference has
an identity. A failed or retired import cannot price or attach a replacement.

## Two or three boards in one Create draft

`StoryboardFilmControls` lets the author plan one, two or three boards.
The 45-second shortcut chooses three 15-second boards and HappyWan.
The total shown for the plan is an estimate. Each image still needs an
explicit approval at its own price. Next board keeps the conversation,
saves any script changes and attaches the exact preceding sheet.
While that save is pending the old board cannot receive a Milo message.
A failed save keeps the edits and the unsent message on the current board.
You can type on the next board while the library refreshes. Milo waits to
send until the lookup finishes. Only the matching owned output can fill
the preceding sheet's reference slot. If it is unavailable the composer
indicates that only the verified images will accompany the text.
New board starts a separate draft and clears the selected references.

`storyboard-film-preview.ts` uses the saved script plus the review for each
exact ancestor. For a common orientation, a complete chain of two or
three clean sheets and a total of at most 45 seconds, `storyboard-film.ts`
maps local times to the film clock in integer tenths. It preserves sound,
speech, authored instructions and exact cell locations. The shot number
runs across the film while each image has its own panel coordinates.
In Milo, the full film and the active board have distinct copy actions above
the shot list. Each action displays its own duration, even after a manual copy
or an edit. If the clipboard is unavailable, reveal and select just the
requested text once. Typing in the board prompt keeps the cursor in place.
Only the last copy action has a temporary confirmation. The film action
uses the exact combined Create prompt.
The board action uses its local clock. The assistant receives the optional
`editor.filmSeconds` only when the film text is available. The context
validator checks that the linked shots start at board one, share a format
and end at that time. A plan for a future board cannot extend the film.
The assistant continues to revise the current board only. The Create review
uses the same copy control and duration above its shot list. Switching scope
clears the previous confirmation and selects the corresponding prompt. Public
examples explain the sign-in step before a guest continues to Create.

The first image keeps the regular handoff identity. The optional `film`
field supplies its duration and one or two ordered following sheets.
The final prompt may contain 20,000 characters for HappyWan or HappyWan
Prime. The reader checks durations, image order, panel coordinates, unique
identities and matching formats again before touching the Create draft.

Guest transfers require the exact same-origin illustration sequence,
including the selected rescue variant. A private transfer keeps all the
owned job identities and original image URLs. Never mix private and sample
assets. Missing parents, mixed formats, detached shot headings or excessive
length keep single-board export available. Every video requires review
in Create. The editor never submits a video job.

## Video destinations

`frontend/lib/storyboard-destinations.ts` owns the import allowlist. Seedance
and Kling reference modes receive the original board in `image_urls`.
HappyWan and Wan 3 use `reference_image_urls`. Opening attachments on
older Kling transfers remain readable. The new reference workflow sends
the board on its own. `kling-v4-5-preview` opens I2V
with a single still in `image_url` and a timed list of written directions.
Keep it outside the 15 published reference destinations. An unrecognized engine, mode or field is
rejected before the video composer can change. Resolution options are a
small tested projection of each Create mode. Default to 720p where available.
A fresh board can stay on `universal` while writing or copying the prompt.
The author chooses a compatible target under Milo or in the export sheet.
Both use `StoryboardDestination.client.tsx`. An unsupported resolution is
rejected before applying a handoff. Older handoffs without this field retain
their existing Create defaults.

A clean, native 4, 6 or 8-shot result can supply the opening without
another generation. `storyboard-opening.ts` computes the same centered
rectangle for the export preview and for the server. It stays inside the
first panel, excluding its inner dividers, and follows the requested 16:9
or 9:16 format. The eight-shot Standard landscape and older transposed
versions require enlargement to meet the
[300 px minimum](https://fal.ai/models/kling/v4.5-preview/image-to-video/api).
The editor labels that case. A separate original included with an old
purchase takes priority when present. New exports do not purchase a frame.

Only confirming Open in Create can request a crop. `POST /api/tools/storyboard/frame`
accepts one job ID. It uses the same reference consent and account checks as
an image upload. `storyboard-source.ts` resolves a ready original for both
script saving and crop export. `storyboard-frame.ts` reads the account's
storage key with a size and time limit, verifies the image and source again,
then uses the normal deduplicated upload service. The handoff carries the
crop's canonical asset ID, dimensions and URL. Never use the board's job
as the identity of this new reference. Nothing is charged or generated
during the transfer. Public examples and annotated boards cannot use this
crop. If storage fails, keep the export open for retry.

`storyboard-generator-handoff.ts` builds the same prompt that the editor
previews. It keeps all shot numbers, reserves space for speech and includes
the latest edit instructions. The account-scoped handoff carries original
media for generation and can carry a separate preview for display. A video requires a separate quote and explicit launch.
The two legacy destination aliases still resolve to their original engines.

When the user or Milo edits a prompt, the video review keeps it by version and
destination in account-scoped React state. Moving a cut updates the two adjacent
bracketed times when every original line opening is present and in order.
An edited heading or an unstructured prompt leaves the text untouched and
disables the sliders until the user restores the suggested version. Time
ranges elsewhere, such as a spoken line, are never rewritten. A complete
clock that contradicts the selected duration requires correction before transfer.

The sound checkbox is initialized from the existing dialogue policy. Its
explicit value goes to both Milo and the video draft for destinations with
an audio switch. Kling 4.0, 4.0 Flash and 4.5 Preview use sound direction in
the prompt and have no audio switch.

## Verification

For a Git Preview, check the [Milo and Tools settings](../deployment/github-vercel.md#release-sequence)
on the exact branch before the build. A working grid and image quotes can
appear even when the assistant is disabled. On the English guest route,
enter a sentence, select shot 3 and open **How does it work?** from the
Milo header. Close the guide and verify that **Ask Milo** opens sign-in
with the message, shot and timing intact. No media generation is needed.
After a branch setting changes, repeat this on a fresh Git build.

On each localized public guide, follow the shared `#storyboard-pricing`
link. Check that the price link opens the editor in the same language,
and compare the 4, 6 and 8 shot layouts in both orientations. The estimates
under Milo come from the image pricing endpoint. Keep live amounts
out of the indexable copy and test the paid confirmation with local doubles.

The December 24 interaction check compared local production builds of
`e101d21031cd` and the Milo changes on `db89fc2c12de`. Each viewport used
five alternating Chromium runs per build after warmup, with a new browser
context, English guest page and the same local pricing database. Median
initial measurements were as follows.

| Viewport | Earlier LCP | Revised LCP | Earlier CLS | Revised CLS |
| --- | ---: | ---: | ---: | ---: |
| 1012 × 997 | 168 ms | 164 ms | 0.000247 | 0.000047 |
| 390 × 844 | 168 ms | 160 ms | 0 | 0 |

The revised page transferred 12,422 additional bytes, including 9,382 for
the public example thumbnails. These local timings cannot predict field
performance. Separately compare each cell's bounding rectangle before and
after selection, since CLS excludes shifts after recent input. The six cells
kept their positions in all ten runs. The previous phone layout hid the grid.

- `tests/storyboard-studio-browser.test.ts` exercises the React editor in
  Chromium and WebKit with local media and synthetic API responses. It covers
  selective suggestions, timing, edits, handoff and a return to a previous board.
- `tests/storyboard-grid-timing.test.ts` checks mask geometry and restores the
  full timeline, shot sounds and revisions on every supported destination.
- `tests/storyboard-illustration-trace.test.ts` checks all 12 original sheets
  against Milo's bytes and traces both working directories with Next's file
  tracer. Keep a literal path prefix for both reads. A dynamic directory under
  `process.cwd()` can bundle the entire public tree into the worker, the
  mobile routes and the sitemaps even with explicit tracing includes.
- `tests/storyboard-milo.test.ts` checks the unified editor context,
  reference perception, proposal restrictions and legacy writing contexts.
- `tests/storyboard-milo-direction-browser.test.ts` covers grid stability,
  targeted messages, guest restoration, completion of missing shots,
  selection prices, approval and input placement on short phones and the
  separation between selection and a paid edit.
- `tests/storyboard-film.test.ts` checks two and three reference exports,
  current Create durations, handoff validation and disconnected sequences.
- `tests/storyboard-lineage.test.ts` covers retiming across versions and
  bounded ancestor lookups.
- `tests/storyboard-script-postgres.test.ts` covers private saves, visibility,
  exact durations, concurrent writes and script recovery.
- `tests/workspace-storyboard-sample-dom.test.ts` verifies import retirement.
- `tests/workspace-pricing-lifecycle-dom.test.ts` checks quote masking and recovery.
- `tests/storyboard-frame-postgres.test.ts` checks owner, visibility, source
  replacement and exact first-frame pixels without an extra job.
- `tests/storyboard-panel-patch.test.ts` and `tests/storyboard-retouch.test.ts`
  compare full-size and compact replacements against the original pixels.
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
