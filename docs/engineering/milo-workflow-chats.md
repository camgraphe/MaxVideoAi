# Milo workflow chats

The generator keeps one active chat per authenticated account, surface and visible workflow. Create, Modify, Extend, Reframe, Retake, Keyframes and References are distinct video scopes. Image Create/Edit and audio Voice/Music/Song/SFX/Ambience have their own scopes. Changing the generation model or implicit provider input mode within Create keeps that chat and invalidates an obsolete suggestion.

## Native clients

Ask Milo in Create uses `/api/mobile/milo`. The app sends the active engine, workflow, settings, prompt and selected reference slots. The native route validates these against the public model capabilities and delegates to the site's prompt assistance service, worker and credit policy. Its media and analyses subroutes verify the signed-in account and reference ownership. The app keeps the active conversation pointer per account and workflow on the device.

Studio uses `/api/mobile/studio/projects` to list projects and read the available assistance allowance. A project URL returns the same account-owned journal as web Studio. Sending a reviewed message enqueues the existing Studio task with its request ID, chosen assistant, policy revision and credit ceiling. Web and native Studio share the same default task budget at every Milo level. Sponsored Lite has a zero customer credit ceiling. Credit-funded mobile turns require confirmation of the displayed maximum. A retry reuses the profile from the original reviewed offer. Project changes are visible to both clients. Reading a journal or opening Ask Milo does not submit a message or start a media generation.

Both native transports require a current bearer session and consent. The web composer retains its same-origin checks. For release qualification, run the mobile Milo, Milo turn media and Studio PostgreSQL tests, then verify the account and a reviewed conversation on the physical device. A passing fixture test does not establish live provider availability.

The native Create route uses the runtime flag `PROMPT_ASSISTANCE_ENABLED`. An anonymous request to an enabled route returns a JSON 401 from the app. A JSON 404 with `NOT_FOUND` means the feature is off; an HTML 404 can mean the deployment predates the native routes. On a protected Preview, authenticate to Vercel first so the probe reaches the application. Enabling this route only exposes the transport. A real reply also requires the environment’s existing assistance policy, worker and provider configuration. Studio message submission additionally requires its conversation task policy.

## Ownership and restoration

`prompt-assistance/session.ts` owns workflow validation and draft canonicalization. `server/prompt-assistance/sessions.ts` projects a bounded display snapshot through the authenticated, no-store session GET. It returns completed turns, the working suggestion/fingerprint and an unresolved request ID, never private reference URLs, raw provider input or billing context. Reads cannot renew sessions or charge credits. A first successful completion renews the existing 24-hour expiry; replay and failures do not. The existing 100-request cap remains.

`usePromptAssistanceTransport` owns the account/workflow lifecycle. Versioned sessionStorage records contain the active UUID, unresolved identity, unsent message and locally edited proposal. They do not contain the transcript or reference URLs. The snapshot rebuilds conversation history; SHA-256 of the canonical current draft protects suggestion application after model/settings/reference changes. Loading is read-only. Scope changes and aborts fence late callbacks.

### Web drafts during model and reference changes

A reference can change the active workflow after the attachment appears. Within one account and surface, Image Create/Edit and Video Create/References/Keyframes carry the unsent message across that transition. An optional local `draftId` identifies copies of the same draft in the tab's existing workflow records. On return, the current text wins for matching IDs, including an empty field after Clear or Send. A different saved message stays in place and the incoming text is available separately. Older records without an ID remain readable. Changing models from a separate source workflow copies text into an empty destination without linking independent drafts.

Only text follows the selection. The previous suggestion is available for manual reuse while mounted. Conversation, submission, review and generation permissions remain scoped to their original context. The local ID never enters an assistance request. See `tests/prompt-assistance-draft-journey-browser.test.ts` and `tests/prompt-assistance-session-browser.test.ts`.

### Settings review and session recovery

For qualified settings review, Send captures a bounded baseline before the message POST: original request identity, canonical draft digest, hard-context digest and known scalar settings. That proof survives a reload while the reply is pending. Restoration checks the same request's read-only status and terminal proposal text against the session snapshot before validating the captured context; a text-less reply cannot lend its proof to an older working suggestion. Hard-context changes revoke the pending proof as well as completed proof, and local epochs fence late digest writes. Completed local proposal persistence replaces the pending baseline. Missing, corrupt, legacy or mismatched evidence never gains review permission from the current draft. This path neither repeats a model call nor changes Apply/Undo or reviewable-control ownership.

The same tab restores its active chat after reload. There is no history picker or cross-device recovery. New chat rotates only the active conversation and analysis scope; the manual editor, model, settings and references remain. Exhausted/expired chats retain their replies and suggestion for review until explicit New chat. An unsent retry message survives that transition. Pending exchanges or reference analyses block reset, including their persisted identities before the recovery component mounts.

Deployed legacy clients used broad surface scopes. On first encounter, only their unresolved exchange or analysis identities cross into the new storage. They are settled under the original IDs without importing a mixed transcript or permitting new messages against that old scope. The user then starts a new workflow chat. Recovery never automatically dispatches another model call or repeats an analysis confirmation.

## Storyboard Maker

A single `image:storyboard` session handles story, visual direction,
selection, dialogue, sound and the timed prompt in Storyboard Maker.
`StoryboardSceneMilo.client.tsx` uses the existing Create composer,
reference picker and transcript with its optional inline conversation
enabled. Only the current reviewed cut appears in the thread. Apply
changes text or prepares an edit for review. It never submits media.
The composer shows the selected shot and its current time range just
above the message. Changing the selection keeps the unsent message.
The optional thread help slot opens a localized guide in place of the
transcript. It preserves the mounted conversation, current proposal,
message and price. Opening help issues no request. The default help link
remains in place on other surfaces.
Plan the rest prepares a request scoped to the missing shots. The user
can edit or discard it before sending. The response is still a proposal.
Show a valid list directly in the transcript with the current cut ranges
and a single approval action. Never write these rows into the storyboard
before approval. If there is already a renderable draft, the secondary
creation action indicates that it would use the current version without
the proposed changes. After approval, position the transcript on the resulting
document or the priced correction fields. The user's timeline stays put.
For a new project, retire the active draft and create a fresh session.
Continue, model changes, attachments, retiming and 16:9 / 9:16 switches
stay in the conversation. The historical `image:storyboard-voice` and
`video:storyboard` scopes remain readable. Other workspaces retain their
composer and recovery behavior.

`storyboard.editor` describes the current state, format, duration, selection,
cues, video preset (including `universal`), sound, resolution, prompt if
available, planned boards and offset. Validate it against the grid, active
cut boundaries and orientation. Single-board times start at zero. The film
clock is computed during export, outside the assistant. The guide in
`frontend/src/server/prompt-assistance/app-guide.ts` handles questions,
vertical staging, dialogue coverage, an action and its consequence,
continuity and the handoff to Create. The assistant must disclose missing
visual evidence whenever it matters.

Only typed library assets and job outputs enter `draft.references`. The
server resolves ownership when assembling the context and again before
loading vision images. Slot zero is the generated board during review or
the preceding board during continuation. Other images identify the cast,
setting, objects or look. The blank mask never enters chat. For an explicit
public example the editor sends a bounded illustration key. The server
maps its count and orientation to a known local WebP. No client-supplied
path is fetched. The usual `NEXT_PUBLIC_PROMPT_ASSISTANCE_LIVE` and
`PROMPT_ASSISTANCE_PERCEPTION_ENABLED` switches, size limits and approval
rules still apply. A metadata-only turn supplies no image pixels.

`storyboard.editor.linkedBoards` supplies the two closest available sheets
in the active sequence, in order, with their local cuts, offsets, aspect
ratios, actions and cues. A linked sheet references a verified input slot
or a known example. A previous board in slot zero stays there. The other
sheets are conversation context only. Only the immediately preceding
board carries into the next image request alongside the creator's chosen
references. When opening a saved project outside the recent list, resolve
up to two missing ancestors by their stored owner-scoped job IDs. Never
infer a reference from a URL or join across a missing board.

`storyboard-conversation.ts` checks a replacement before the Apply action.
Without a selection, numbered visual rows must cover the current count
in order. With a selection, use exactly those shot numbers in ascending
order. Keep the original numbering even for a single shot. The reader
also accepts a complete list from an older conversation and applies only
the selected rows. Each visual direction has a 150-character limit.
Audio uses one
`AUDIO 3 | speaker | spoken words | sound` or `SILENCE 3` line per affected
shot. Blank audio fields clear a cue. A replacement video prompt must keep
the exact bracketed times and cells and all unselected shot lines. Invalid
or stale suggestions remain reviewable. The one-board transfer limit is
2,400 characters. See [Storyboard](storyboard-workspace.md) for combined
prompts, price ownership and saving.

## Language

Milo's conversational reply honors the most recent applicable explicit reply-language instruction, including an ongoing preference still available in the conversation context. Otherwise it follows the language of the user's current own instruction, separately from quoted or supplied material, the editor and requested scripts/lyrics. If that language is unclear, it keeps the established conversation language; UI locale is only the last fallback.

The provider receives the latest eight completed exchanges before the current message. A reply-language preference outside that context is not retained by this policy, even when its earlier message is still displayed in the chat. This clarification adds no persistent preference or translation of stored replies.

Proposed-text language is chosen separately. Visual generation instructions default to English, including revisions of drafts in another language. Literal dialogue, captions, signage and names retain the requested wording/language. Voice scripts and lyrics retain their intended spoken/sung language. An explicit alternative instruction language is honored where the generation model supports it; model-specific English-only requirements remain authoritative. These instructions are shared across Lite, Standard and Max; underlying model names stay out of product copy.

## Creative constraints

Milo should preserve each negative constraint's intended scope. A specific exclusion must not become a ban on related content, and an element that is unnecessary is not automatically forbidden. For example, an image that communicates without a slogan does not imply excluding every other visible word. Explicit exclusions and supported setting constraints remain authoritative; unspecified creative details still allow reasonable choices.

This policy belongs to the shared provider instructions for every assistance level. Request transport and destination decoding preserve the supplied context and valid proposed text without a keyword filter. Offline scope fixtures check that boundary and policy inclusion; they do not establish real-model semantic compliance.

## Verification, 2026-10-30

The session and live PostgreSQL tests exercise real disposable PostgreSQL, ownership/scope fences, no-store reads, minimal snapshots, completion-only expiry, replay, failed/pending requests and the session cap. Chromium regressions cover mode/account switching, reload, edited suggestions, New chat, stale context, legacy recovery, failed recovery, a completed 100th request, read-only hydration and expired/legacy reference analysis recovery.

Four synthetic live Lite requests also completed: French conversation with English dog-to-cat revision; English visuals preserving exact French dialogue; a French voice script remaining French; an explicitly requested Spanish visual prompt. Usage across these four checks was 9,332 input and 1,169 output tokens (2,874 cached input). They used direct test provider calls and did not modify a customer's credit ledger. This is sample output evidence, not a broad multilingual quality benchmark.

A fresh whole-change review found four important lifecycle defects. Each was reproduced and corrected: legacy pending identities, exhausted-session result loss, editable input during restoration, and retryable failure text lost during hydration. The 82-check focused suite passes after rebasing on main, including browser and PostgreSQL coverage. One additional prepared-analysis regression then reproduced an obsolete recovery lock; all 11 lifecycle/perception checks pass after its correction. TypeScript and exposure checks pass; lint has no errors and seven pre-existing unrelated warnings. The initial full validation run reported two affected UI regressions (fixed and rerun), a tariff environment fingerprint mismatch while this worktree was being edited, and an unrelated Turnstile browser assertion. On the unchanged candidate commit, both unrelated tests passed when rerun separately, including all 27,071 tariff checkpoints. The four isolated Studio integration cases, production build and responsive visual check (320–1,440 px) also pass. This is combined evidence from the broad run and focused reruns, not a claim that the entire suite was rerun green in one invocation on the final commit. Final CI remains the merge gate; no new database migration is required by this change.
