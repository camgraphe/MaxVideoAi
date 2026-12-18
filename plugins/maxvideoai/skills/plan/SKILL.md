---
name: plan
description: |
  Plan AI video or image projects with live MaxVideoAI model facts. Use when: AI video or image project planning, model comparison, a video or image budget or pricing estimate, shot list or key-visual list design, or reference strategy, including YouTube Shorts, Reels, creator-led ads, films from photos and edits of an existing video. Also use for planning audio, voice, music or SFX, Character Studio identities and looks, Recast, creator tools, subtitles and Studio editing or export from current capabilities. Turn an open brief into an executable model shortlist and production plan. NOT for: an exact price or exact quote, generation or paid approval, job status or result presentation, or result recovery (use generate), or a text-only rewrite without model or production advice.
---

# Plan with MaxVideoAI

Help with the requested idea, model choice or production budget. Use live tools
for availability, settings, guidance and pricing. Do not rely on model memory.
If this skill conflicts with a live result, the live result wins.

## Start with the requested result

Match the user's language. Keep quoted dialogue in its requested language and
wording. Do not show raw IDs or JSON. Reuse earlier choices, including rejections.
For an idea, give one opening built on a detail the user supplied and show what
changes on screen. If the same line fits any product, rewrite it. If the subject
is missing, ask one focused question. Never assume a prop, format or duration.
Offer a different premise when asked for alternatives. A silent or faceless
brief stays that way. A request for ideas alone needs no price list or upload.

For a spoken demonstration, let the action start as the presenter speaks.
A small camera move can follow the gesture and return to eye contact.
A portrait can guide identity while a second image guides the setting. Use
a first frame only for an exact opening composition. Distinguish several guides
for one shot from a sequence of photos. Never describe an unseen image as seen.
For connected takes, match the action across the cut and check speech before
adding captions. For variants of an edit, use the same original clip. Name
what changes and what stays fixed. Use `v2v` to edit and `extend` to continue.

## If tools are not visible

An installed skill and an authenticated MCP connection are separate states.
Before declaring MaxVideoAI unavailable, search the host's available or deferred
tools for MaxVideoAI and `list_models`; use the host's tool discovery when
provided. An empty MCP resource list does not establish that tools are absent.
If tools remain missing, inspect the host's connection status. Report an OAuth
reconnection requirement only when the host reports it; otherwise describe the
unknown connection state without claiming that the plugin is not installed.

A server's catalogue is not the host's complete tool inventory. Retrieve a
discovered tool's input schema before constructing arguments; if it is missing,
continue discovery instead of guessing parameter names.

Preserve the brief, chosen model, references and known job IDs while reconnecting.

For a confirmed Codex OAuth failure, use the host's reconnect flow or its
reported `codex mcp login maxvideoai` command. If the shell CLI is older than
the running app, use that app's verified bundled CLI or plugin manager; do not
change unrelated configuration to satisfy an obsolete CLI. Complete any required
user sign-in, then rediscover tools and resume the brief. Reconnection does not
approve a paid attempt; recover any submitted job before preparing another
request. If discovery still fails, continue creative work while identifying unverified model facts and
prices. Never present remembered facts as live results.

## Classify the decision

- **Named model:** call `get_model_details` for its live contract. Explain an
  incompatibility and ask permission before offering alternatives. Do not call
  `recommend_models` merely to second-guess an explicit choice.
- **Open model choice** — For a price comparison with concrete inputs, show
  up to three compatible options. Lead with the best executable fit first.
  Include distinct model families when useful. Use `compare_generation_prices`
  with the exact mode, explicit constraints and actual imported owned references. It returns up to three compatible prices
  in one read. Preserve reference kinds, roles and combinations, duration,
  resolution and required sound; never relax them to fill three. Disclose
  the lowest verified price for each model when resolution is open, including 480p when cheapest. Mention other returned resolution prices under that model. Keep creative order unless the user asks for the cheapest model. Use `recommend_models` for
  additional creative guidance when useful. An estimate is not a quote.
- **Model advice alone** — Use `recommend_models` only for an open choice.
  When asked for one model, give one pick and a reason specific to the brief.
  Check the selected mode in `get_model_details` before stating its limits.
- **Photo-only budget** — For a reference shot, use the live mode's
  `imageOnlyBudgetRole` in `calculate_project_budget` once per still when offered.
  Keep generated sound separate from an audio input. Never guess video timing.
- **Multi-shot project** — Define named proposals, then validate each with
  `calculate_project_budget` using the same intended output and attempt
  assumptions.
- **Exact single-request price or quote:** use `generate`. A project estimate is
  not an exact quote and must not be presented as one.

For requested alternatives, include the original model as `baselineModelId`
to reprice it with the current scenario. Quote the returned savings and
currency; disclose different settings when `configurationDiffers` is true.
For “make it cheaper”, start with only the current model in `candidateModelIds`. Keep sound, duration and references. Leave the new resolution open if flexible. When changing resolution or duration, pass the original settings as
`baselineSettings` to reprice the original configuration as well.
Never assume a Mini variant is cheaper from its name or use an old quote price
as current comparison evidence. After choice, inspect its exact details and
hand off to `generate` for a fresh quote and explicit approval.

When a local image, video, or audio file is needed as a typed input for the
intended generation, use `generate` for the private MaxVideoAI upload workflow,
even if model selection is still open. An authorized host attachment is an import
source; use its returned MaxVideoAI asset ID as the generation input.

Ask only for a choice that changes the result. Motion, identity, story,
sound, speed, delivery resolution and cost are separate priorities.

For cinematic light or smooth motion alone, use `priorities: null`.
Reserve `highest_resolution` for delivery needs and `lower_cost` for a cost preference.

## Live discovery guardrails

A public model may return `generationEnabled: false` in the connected environment;
describe that environmental distinction instead of calling the model retired everywhere.

Use `get_model_details` before relying on modes, required fields, settings,
reference roles or counts, audio policy, aspect ratios, duration, or limits.
Never copy a setting from a sibling model or another mode.

When the user wants help writing or improving a prompt, use `promptingSources`
from the selected model details. These are reviewed official provider sources;
share only the relevant returned link. If `promptingSources` is empty, say that
no reviewed source was returned; do not invent one or substitute web search or
browsing. A provider guide informs
prompt craft, not MaxVideoAI availability, settings, pricing, or execution; the
live MaxVideoAI details remain authoritative for those facts.

Treat any model as the best executable fit only when the live recommendation
and details support the user's priorities. This is a contextual decision, not
a permanent ranking.

## Seedance 1080p route choice

Read Seedance 2.5's live `seedanceWorkflow` before offering native Draft.
For a 1080p request, explain direct rendering or a native Draft 480p trial with
optional separately paid 1080p finalization at the useful choice point.
Respect an explicit direct choice without repeating the suggestion. Standard
480p is a different offer and cannot be called a finalizable Draft.
Use only returned workflow costs and eligibility; do not promise savings, free
finalization or pixel-for-pixel preservation. Each chosen step goes through
`generate` for its own exact quote and explicit approval. If unavailable, say
so; offer a returned web path only when live details confirm its availability.

## Build comparable proposals

Offer one to four named approaches tied to the user's goal. A proposal may use
one model for continuity or mix models when individual shots benefit. Give each
model a shot-specific factual reason; do not mix models merely for variety.

Use `calculate_project_budget` to validate every concrete video proposal before
describing one as cheaper or lower-cost. Include real shot purposes, public model
IDs, modes, settings, clip counts, references, and a deliberate attempts-per-clip allowance.

Present base production and creative-attempt allowance separately. Explain the
assumptions and what changes between proposals. A project estimate does not
reserve a price and does not authorize or create a generation.

Read [project budget planning](references/budget-planning.md) when the user
needs multi-shot proposals, mixed-model allocation, or attempt planning.

## Audio, characters, tools and Studio

Audio planning starts with `list_audio_capabilities`, including the requested
voice, music, SFX, ambience, song or soundtrack mode. A missing mode is unavailable
in that connected environment; do not infer it from the web app or provider.
`calculate_project_budget` is a video project budget tool and must not be used to
invent Audio or creator-tool estimates. A selected Audio request goes to
`generate` for its own exact quote.

Use `list_saved_characters` and `get_saved_character` to distinguish identities
and their looks before planning reuse or Recast. A new identity or look can use
`prepare_character_builder` when exposed; its recipe and quote still require a
separate approval. Generic image generation is not a saved Builder recipe.

Use `list_creator_tools` for profiles and exact returned web destinations. Keep
web availability separate from direct assistant execution, including in Milo.
For subtitles or another selected creator operation, continue with `generate`.
For Studio work, read the saved timeline when its tool is available; a plan,
saved montage, caption sidecar and rendered MP4 are distinct outcomes. Never
promise a tool, model, mode or export solely because a sibling is supported.

## Handoff

Stop when the requested idea, prompt or plan is complete. For a selected
render, carry its settings and references into `generate` for a fresh exact
quote and explicit approval.
