# Changelog

## 0.3.10

- Start creative requests with the user's material and a concrete action. Keep
  the language of spoken lines separate from the language of the conversation.
- Give one choice and a reason when asked for one. Keep silent openings visual
  and stop at the price for a quote-only request.
- Distinguish a portrait guide, a fixed first frame, a new take and a change to
  the original clip. Follow the connected model's timing and reference rules.
- Estimate photo-only reference shots before upload when the live mode offers
  that option. Actual generation still requires owned media and an approved quote.
- Pin the installation command and release links to this package's version.

## 0.3.9

- Follow the selected model's live frame and guide requirements. HappyWan and
  HappyWan Prime support first-frame-only, last-frame-only and two-frame creation,
  plus additional video guides in compatible source-video modes.
- Import private references in ordered batches of up to eight files. Keep
  successful asset IDs in their original positions and retry only failed files.
  The local file helper accepts upload links from the dedicated OpenAI review origin.
- Compare verified video prices by resolution when the user leaves that choice
  open, including the lowest supported price and other available resolutions.
- Add guidance for audio, Character Studio, Recast, creator tools, subtitles,
  and saved Studio edits and exports when the connected server exposes them.
- Refresh the host setup guides, examples and product screenshots. Add the
  Paper Run production example and illustration.

## 0.3.8 — 2026-10-18

- Explain native Seedance 2.5 Draft 480p and separately approved 1080p finalization using live workflow fields, prices and owned lifecycle.
- Offer the direct 1080p versus Draft-then-final choice once, respecting explicit user choices; ordinary 480p is never a finalizable Draft.
- Requires deployed workflow-capable server metadata and refreshed host discovery; package publication does not establish new host qualification.

## 0.3.7 — 2026-10-04

- Preserve the brief, selected model, references and known jobs during reconnect;
  recover an existing submission before preparing another paid request.
- Clarify that authorized host attachments become generation references only
  after import returns owned MaxVideoAI asset IDs.
- Keep live model capabilities and exact quotes authoritative while the server
  evolves its separately gated Studio timeline and export tools. Package
  publication does not enable those gates or establish new host verification.

## 0.3.6 — 2026-09-22

- Clarify installed-package discovery, deferred tool lookup and OAuth reconnection
  while preserving the user's brief and selected model.
- Keep planning and generation skills focused; clarify creative-quality priorities,
  project estimates, status recovery and server-directed polling delays.
- Document the Node.js helper for private local references and retain successful
  imports when retrying a partial batch.
- Verify compact, complete MCP results and exact-quote approval boundaries in the
  publication checks. Host selection remains controlled by each client.


## 0.3.5 — 2026-09-16

- Supersede the cancelled 0.3.4 publication candidate with corrected proof
  captions in all seven remaining guide and example consumers.
- Describe the public homepage and Claude-result composite without claiming a
  model selector or matching videos in workspace and Library screens.
- Preserve host-specific evidence limits and the existing colorful product
  captures; omit a version-specific release card from the current bundle.

## 0.3.4 — 2026-09-16

Publication cancelled: the immutable source tag `maxvideoai-plugin-v0.3.4`
was created, but evidence-copy review failed before public repository release
or Official MCP Registry publication. Version 0.3.5 supersedes this candidate.
The 0.3.4 source tag must never be moved, deleted, or released.

- Refresh both GitHub product stories against the redesigned public MaxVideoAI
  site with seven distinct production captures on light, colorful surfaces.
- Add the live OpenClaw and tested self-hosted n8n paths while keeping their
  host, package, store, and automation limits explicit.
- Cover the current production toolbox and newer model-comparison surface
  without embedding a stale model list or price table in the plugin.
- State the live video/image MCP boundary explicitly while keeping Audio
  generation and Studio montage described as server-gated, not live features.

## 0.3.3 — 2026-08-29

- Point the Codex installation path at the focused public plugin repository and
  its matching immutable release tag.
- Replace stale candidate-versus-public wording with a durable releases link and
  a version-parity check.
- Derive the release-card version and filename from `VERSION` so future patch
  releases cannot silently reuse an older label.

## 0.3.2 — 2026-08-28

- Publish proof-led package and discovery metadata with reviewed setup guidance
  for Claude, ChatGPT, Codex, and compatible MCP clients.
- Keep the shared OpenAI plugin journey qualified by directory approval, with a
  developer-mode MCP fallback and OAuth on first use.
- Strengthen deterministic mirror publication with review-gated drift checks and
  adversarial release, content, and asset validation.

## 0.3.1 — 2026-08-28

- Document the namespaced Codex skill invocations as `$maxvideoai:plan` and
  `$maxvideoai:generate` so explicit skill routing works in a fresh session.

## 0.3.0 — 2026-08-28

- Import private reference images and videos into the MaxVideoAI media library
  without publishing them on a public URL.
- Add the reviewed `import_reference_files` workflow and local helper for Codex
  and Claude Code, with multi-file support and returned library asset IDs.
- Keep the browser upload handoff as a manual fallback for hosts that cannot pass
  private files directly.
- Preserve exact quotes and explicit approval before every paid generation.

## 0.2.0 — 2026-08-27

- Add separate `plan` and `generate` workflow skills for Codex and Claude Code.
- Keep model availability, capabilities, and pricing live through MaxVideoAI tools.
- Clarify that connection is free, a MaxVideoAI account is required, and paid
  generation always waits for an exact quote and explicit approval.
- Add deterministic public release packaging with per-file checksums.

## 0.1.0 — 2026-08-24

- Initial MaxVideoAI remote MCP connector package.
