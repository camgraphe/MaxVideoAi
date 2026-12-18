# MaxVideoAI MCP distribution packages

## ChatGPT package history, 18 December 2026

The portal showed 0.3.32 in review at 13:04 UTC and approved at 13:45 UTC.
OpenAI confirmed publication at 14:39 UTC. By 14:45 UTC the
[public listing](https://chatgpt.com/plugins/plugin_asdk_app_6af7c45d28c48191982cf5be6eb7e058)
showed 0.3.32 and the new photo, UGC and budget starters. The two skills
and listing changed. The single server, OAuth binding and 48 active tools
were retained. Both copies of the manifest omit the optional country list,
preserving the existing [availability settings](https://developers.openai.com/plugins/deploy/submission).
The
[Codex and Claude package](https://github.com/camgraphe/maxvideoai-plugin/releases/tag/v0.3.10)
and its [MCP Registry record](https://registry.modelcontextprotocol.io/v0.1/servers/com.maxvideoai%2Fmaxvideoai/versions/0.3.10)
were independently published as 0.3.10. See the
[distribution record](../../plugins/maxvideoai/docs/distribution.md) for verification details.

## OpenAI directory publication, 27–28 November 2026

MaxVideoAI 0.3.29 was published by its owner on 27 November. On 28 November the portal showed it publicly listed. A signed-out search returned the correct listing, and its install button opened ChatGPT sign-in with a return URL for that listing. The website field links to the MaxVideoAI MCP hub. This supersedes the September OpenAI submission assessment below. [Published listing](https://chatgpt.com/plugins/plugin_asdk_app_6af7c45d28c48191982cf5be6eb7e058)

The same directory plugin can be selected in supported Codex task views under **Sources → Use plugins** when available in the user's workspace. Terminal users can install the current verified package with the commands in the Codex guide. The versions identify their respective distributions. The available public evidence for first-time OAuth and tool execution remains scoped to the hosts in the compatibility matrix. [OpenAI usage guide](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt) · [Codex installation guide](https://maxvideoai.com/integrations/codex)

Latest n8n checkpoint: [12 October approval, 18 October availability check](#n8n-approval--2026-10-12-availability-rechecked-2026-10-18).
The [plugin distribution record](../../plugins/maxvideoai/docs/distribution.md) tracks the latest verified GitHub release and MCP Registry version.
Earlier checks cover [5 October](../operations/mcp-distribution-publication-2026-10-05.md) and [4 October](../operations/studio-mcp-distribution-rollout-2026-10-04.md).
The corrected n8n workflow 19591 was approved and published on October 12;
its canonical public page remains accessible on October 18. These observations supersede the dated
version/public-visibility claims below; historical evidence is preserved.

Checked: 2026-09-17; n8n public listing rechecked 2026-09-25
Overall state: **OWNED-SITE DIRECT RELEASE + OFFICIAL MCP REGISTRY 0.3.5 ACTIVE/LATEST — MCPBEAT OWNERSHIP CONFIRMED; GLAMA OWNERSHIP AND AUTHENTICATED HEALTH CONFIRMED; N8N WORKFLOW 19591 PUBLICLY LISTED**

This file records evidence and owner decisions. It does not authorize another submission, account creation, listing,
deployment, feature-flag change, or use of a third party's marks. Directory rules are current and unstable; recheck all
linked primary sources on the day an owner authorizes a new submission.

## n8n approval — 2026-10-12; availability rechecked 2026-10-18

The owner-provided `OUTREACH/sources/2026-10-12/n8n-approval/CONTROLE.txt`
records the approval email received on October 12 at 22:41 Europe/Madrid,
public availability, and full semantic parity of the public 21-node JSON with
the corrected file resubmitted on October 11. The companion evidence is
`approval-mail.txt`, `public-workflow.json`, `json-parity.json` and public captures.
Serialization hashes differ; this is object parity, not identical upload bytes.
These records supersede the October 5 pending-update state below.

On October 18 the canonical [template 19591](https://n8n.io/workflows/19591-turn-creative-briefs-into-approved-maxvideoai-generations-with-human-review/)
was read again and remained accessible. The store projection returns to `listed`.
This availability check is not a new compatibility test. OAuth remains manual;
the tested path is self-hosted n8n 2.38.7 MCP Client, with a fresh exact quote,
human approval of that quote, then confirmation. n8n Cloud, MCP Client Tool / AI
Agent and private-reference automation are not newly validated. No workflow was
submitted, imported or executed, and no generation was purchased for this update.
The two other candidate workflows have no verified public listing.

## n8n update submission — 2026-10-05

The existing owner session was recovered in Codex's in-app browser, the surface
used by the earlier submission. Chrome's separate session required sign-in.
No new account, password reset, credential disclosure or duplicate workflow was
needed. The owner-authorized update used `Upload new version` on existing
Creator Portal workflow `19591`.

The exact submitted file was `distribution/n8n/brief-to-approved-generation.json`,
SHA-256 `56bd2f781c5935a47b5a936c04f5759256e7d62e5fcc6b38d673c0ba036cb0dc`:
21 nodes, disabled, zero credential references and no pinned data. Its ten
focused contract checks passed without spending credits or generating media.
The portal accepted the upload and returned to the dashboard showing
`Pending` / `Under review`, dated `2026-10-05`. `Share new template` is disabled,
so the campaign and completion workflows remain queued and unsubmitted.

The portal warns that uploading a new version unpublishes the template from
the library until review. A subsequent anonymous check still returned HTTP 200
for both its direct public page and API; the API still served the historical
20-node object, canonical digest
`c319a482382a11f8b38a78ed7aeca631b3a09fc0d63bd36cb20579b5d7f8141a`.
This is submission evidence, not approval or public parity for the new version.
The private `Copy JSON` control reported success, but the supported clipboard
reader returned empty text; no private-payload parity is claimed.

The authored store projection moves from `listed` to `submitted` for the pending
update. Direct MCP availability, route publication, indexing, acquisition and
dated host evidence retain their owners and states. After approval, compare the
public authored fields against this exact candidate before restoring `listed`.

## n8n qualified source revision — 2026-10-04

This section preserves the qualification checkpoint before the October 5
submission above; its source-not-submitted and sign-in observations are historical.

The public [workflow 19591 payload](https://api.n8n.io/api/templates/workflows/19591)
was compared with the historical submitted file whose SHA-256 is
`8ff097dd42bed75d5fa95c812c71f76acbce81b522af1531460da6de4e41ce3d`.
All authored fields were deeply equal: 20 nodes, disabled state, no credential
references, and the original fixed 15-second recovery wait. The canonical JSON
digest for both objects was
`c319a482382a11f8b38a78ed7aeca631b3a09fc0d63bd36cb20579b5d7f8141a`.
This establishes object parity; API serialization does not preserve upload bytes.

The current source adds a native Rename Keys adapter for n8n's reserved
`arguments` field and obeys returned retry delays, stop signals and the
20-status-call bound. It has 21 nodes and passed 19 deterministic actual-engine
cases on n8n 2.38.7 / Node.js 24.19.0, with real 5/15/30/45-second waits and
authored-field import/export parity. See the
[qualification scope and reproducible harness](../../distribution/n8n/README.md#october-4-recovery-revision-and-engine-qualification).
Live OAuth, paid generation, n8n Cloud and AI Agent invocation were not repeated.

| Current source candidate | SHA-256 | Distribution state |
| --- | --- | --- |
| `distribution/n8n/brief-to-approved-generation.json` | `56bd2f781c5935a47b5a936c04f5759256e7d62e5fcc6b38d673c0ba036cb0dc` | `qualified_source_not_submitted` |
| `distribution/n8n/campaign-queue.json` | `7e536cdf3f6599ee01c85424d153db86e8b9874a2978542f49b72df83f7bf650` | `queued_unsubmitted` |
| `distribution/n8n/completion-notification.json` | `845f2210ec5eda6d6d691ec4a76ec556cf4eeafcacff1282198f57b637e35bf8` | `queued_unsubmitted` |

The new brief revision is not published. The existing listing retains its
observed historical payload until the merged candidate is submitted through
the normal owner Creator Portal flow and its public readback matches. The
portal currently requires owner sign-in. Update existing workflow `19591`;
do not create a duplicate or relabel the September submission hashes. The
other two candidates remain unsubmitted, and store state stays `listed` only
for the existing brief listing, without promoting host-compatibility claims.

## n8n public listing — 2026-09-25

[Workflow 19591](https://n8n.io/workflows/19591-turn-creative-briefs-into-approved-maxvideoai-generations-with-human-review/)
is now publicly readable in n8n's workflow library. Its title, overview and
setup describe the brief, exact `quoteId`, explicit human approval, one
confirmation and bounded status recovery of the reviewed brief candidate.
The public page instructs users to attach their own MaxVideoAI OAuth2
credential manually. This advances only the n8n template-library store state
from `submitted` to `listed`; the self-hosted n8n 2.38.7 MCP Client checkpoint
remains `tested_with_limits`. This listing supplies no n8n Cloud, MCP Client
Tool / AI Agent, private-reference or token-refresh validation. The two other
reviewed JSON candidates have no public listing verified in this check. Earlier
`Pending` / `Under review` records below are dated historical checkpoints.

## Store website links — 2026-09-17

The owner approved adding useful first-party destination links to existing
store profiles and checking the same field during later authorized submissions.
Keep this distinct from store acceptance and host-compatibility evidence:

| Surface | Link state observed | Follow-up |
| --- | --- | --- |
| [Glama connector](https://glama.ai/mcp/connectors/com.maxvideoai/maxvideoai) | The claimed Publisher profile was saved with `Operator website` = `https://maxvideoai.com/mcp`, `Documentation` = `https://maxvideoai.com/docs/mcp`, operator `MaxVideoAI`, and first-party relationship. The public connector now renders both destinations as clickable links. Its `/mcp` anchor currently has `rel="nofollow noreferrer"`: this is a direct referral link, not a promise of ranking credit. The trust-center field was left `Unknown`; the restrictions field states account/OAuth and exact-quote approval requirements. | Recheck the public anchor after Glama profile or registry synchronization changes; do not alter technical connection metadata for link placement. |
| [n8n Creator profile](https://creators.n8n.io/dashboard) | `Custom Link` was saved as `https://maxvideoai.com/integrations/n8n`; the portal confirmed `Creator profile updated` and says public changes can take up to 12 hours. The [public profile](https://n8n.io/creators/maxvideoai/) still returned 404 while workflow `19591` remained `Pending` / `Under review`. This is **not yet a public backlink**. The submitted workflow JSON was not changed. | Once n8n publishes the profile or workflow, inspect the actual public `<a href>`, link attributes, and HTTP destination. Do not count a private profile field as a public link. |
| Official MCP Registry | Active `0.3.5` metadata already carries `websiteUrl: https://maxvideoai.com/mcp`. The API value is useful for downstream ingestion but is not by itself an HTML backlink. | Check each downstream listing's rendered link separately. |
| [GitHub repository](https://github.com/camgraphe/maxvideoai-plugin) | The rendered README includes several direct MaxVideoAI links, including the MCP and host guides, but the inspected outbound anchors have `rel="nofollow"`. | Keep the links for users and referrals; do not count them as verified followed links. |
| MCPBeat | Its public record already offers a website link to `https://maxvideoai.com/mcp`; no edit was needed. Its security challenge prevented an inspection of the live anchor's `rel` value. | Recheck the rendered target and link attributes during the next directory review; do not label it followed without evidence. |
| ClawHub and mcpdirectory.dev | Their checked public records exposed the MCP endpoint and/or GitHub repository, but no direct link to the MaxVideoAI marketing site was verified. | Add a relevant first-party guide link only through a documented owner-edit or next reviewed package-version path; do not republish solely to manufacture a backlink. |

For each **future authorized** store submission, choose one useful canonical
destination by audience (`/mcp` for general MCP discovery or the exact
integration guide for a host). Use an official website/custom-link field when
the store offers one; never substitute the authenticated API endpoint for a
marketing destination. After publication, verify the public HTML contains a
clickable anchor to the intended HTTPS URL, record its `rel` value, and check
the destination resolves. Track referral traffic and Search Console discovery
separately. A nofollow link or a private/pending listing must not be reported
as proven SEO ranking benefit. Preserve existing submission hashes and review
state unless a separately reviewed content update is required.

## Glama authenticated-health follow-up — 2026-09-17

The owner [test profile](https://glama.ai/mcp/connectors/com.maxvideoai/maxvideoai/admin/test-profile)
now shows `OAuth Authenticated` and a successful connection test at
2026-09-17 23:01:04 Europe/Madrid. The [public connector record](https://glama.ai/mcp/connectors/com.maxvideoai/maxvideoai)
showed `Ownership verified`, `Healthy`, `OAuth` / `Works in Glama`, and 15
discovered tools at its 23:03 check. This supersedes the earlier `Unhealthy`
snapshot below; that snapshot remains as the diagnosis before authentication.

The persistent Glama OAuth grant belongs to a new isolated MaxVideoAI test
account without a payment method, not the owner CamGraph account. A read-only
Supabase Auth check confirmed the active Glama consent for that account with
`openid email profile` and no revocation. No paid tool, generation, or wallet
action was used to establish health. The grant can nevertheless reach the
account's MCP capabilities; the displayed scopes are not a per-tool spending
limit. Production request logs show one successful consent POST (HTTP 303)
followed about one second later by a second POST (HTTP 400), which displayed
`authorization_failed`. The later error does not undo the first approval; its
exact duplicate-submit trigger was not established. Do not reauthorize solely
because of that second screen.

Glama currently displays an access-token expiry on 2026-09-18. The existing
daily MCP follow-up now checks whether Glama remains authenticated and its
health check still passes after that expiry, without reauthenticating or
invoking paid tools. This checkpoint proves Glama's own authenticated health
and tool discovery, not a complete third-party host lifecycle, token refresh,
or a service-level availability guarantee.

## n8n review follow-up — 2026-09-17

The private Creator Portal workflow [`19591`](https://creators.n8n.io/workflows/19591)
is now `Pending` / `Under review`, dated 2026-09-17, and is not publicly listed.
The reviewer email from `creators@n8n.io` asked for explanatory stickies so
readers can understand the workflow before publication. `Share new template`
is disabled again; the other two candidates are still unsubmitted. The earlier
2026-09-15 checkpoint below remains a dated record, not current portal state.

At the earlier 2026-09-17 checkpoint, the public Glama connector displayed `Ownership verified`,
`Unhealthy`, and `OAuth` / `Works in Glama`. Glama explicitly said its latest
health check could not complete. The owner [test profile](https://glama.ai/mcp/connectors/com.maxvideoai/maxvideoai/admin/test-profile)
is set to OAuth 2.0 but says `Not Authenticated`; its connection history shows
HTTP 401 `Authentication required` (latest visible profile test 2026-09-17
21:24). A fresh unauthenticated `initialize` POST to the production MCP URL
returned the same 401 and a valid `WWW-Authenticate` protected-resource
challenge. This diagnoses Glama's missing test authentication, not a proven
production outage. The public Glama record remained `Unhealthy` at its
21:58 check. Ownership, OAuth compatibility, and authenticated health remain
independent signals; no test credential was supplied in this checkpoint.

[Glama's connector guidance](https://glama.ai/mcp/faq) says unhealthy
connectors are not indexed for search. Its [indexing methodology](https://glama.ai/mcp/methodology)
calls for an isolated sandbox credential or dedicated test account for
repeated introspection, not live user credentials or data. Do not authenticate
the owner CamGraph account into Glama's persistent test profile, change the
production connector URL to staging, or weaken MaxVideoAI's OAuth requirement
to turn the badge green. At that point, a separately authorized isolated test
account and an explicit decision about which connector Glama should test were
required before granting OAuth access. The newer checkpoint above records that
the isolated-account grant and authenticated health check have since succeeded.

Glama's `by com.maxvideoai` label is the namespace of the existing official
Registry identity, not the public brand spelling. The authored
`plugins/maxvideoai/server.json` and the live Registry record both use
`com.maxvideoai/maxvideoai` at version `0.3.5`; the human-facing title is
`MaxVideoAI`. The [official namespace rule](https://modelcontextprotocol.io/registry/authentication)
uses reverse DNS for domain-verified publishers, so `maxvideoai.com` becomes
`com.maxvideoai`. The [Registry's administration guide](https://github.com/modelcontextprotocol/registry/blob/main/docs/administration/admin-operations.md)
describes the server name as an immutable identifier. Glama's listing editor
exposes the display name, description, categories, thumbnail, and URL but no
namespace rename control; its separate Publisher profile has operator fields.
Keep the current identity and ownership/history intact. A cosmetic namespace
change would require a separately published identity and a migration decision,
not a casing fix or a health-check fix.
A repository-wide sweep found no `com.maxvideoai` occurrence in the first-party
frontend, root or plugin README, or ClawHub/n8n distribution assets; those
human-facing surfaces use the MaxVideoAI brand rather than this Registry key.

MCPBeat refreshed to version `0.3.5`. At the later 2026-09-17 check its page
showed a top-level `not responding` badge after two missed checks while its
endpoint detail still said `answering`, with 90/92 successful checks over 24
hours. These independent, time-window signals do not prove a persistent
production outage or a MaxVideoAI SLA; the earlier `0.3.3` row below has been
refreshed to avoid presenting it as the current version.

The revised brief candidate retains the original overview Sticky Note and adds
three non-connected notes for quote preparation, exact human approval, and
single confirmation with bounded status recovery. After checking the
[reviewer's visual-guidelines video](https://www.youtube.com/watch?v=RScKsGfrhs4)
and [official annotation template](https://n8n.io/workflows/13868-auto-generate-sticky-notes-and-rename-nodes/),
the 267-word main guide is explicitly yellow, while the three short white
section notes extend behind their node groups. No executable node, connection,
credential, setting, or activation state changed. Two upload attempts with the
earlier annotated revision failed; a fresh-page retry with that revision and
another after the visual-guideline adjustment also returned `Could not upload
new version. Please try again.` At that point the dashboard still showed
`Pending` / `Implement changes` with its original 2026-09-14 date. Those four
version-upload attempts did not complete; the portal did not expose a specific
cause in the visible error.

Before the correction submission, the [official sticky-note rules](https://n8n.notion.site/Sticky-note-guidelines-for-templates-2aa5b6e0c94f8058b0aefddd02655887)
were checked against the file: exactly one upper-left yellow overview (267 words),
`### How it works` and `### Setup`, and three white section notes below 50
words spanning multiple nodes. A red warning note is optional, not a review
requirement. The JSON is valid, disabled, credential-free, has no pinned data
or instance metadata, and contains none of the common WAF patterns `=>`, `?.`,
`${...}`, `<script`, or emojis. n8n's [upload-error guidance](https://support.n8n.io/article/fetch-error-post-https-api-n-8-n-io-api-workflows-no-response-failed-to-fetch-error)
still makes a Cloudflare false positive possible; the generic portal toast did
not provide an HTTP status, so WAF blocking is not established here.

The Creator Portal dashboard's `Implement changes` action for workflow `19591`
exposed its own `Upload workflow JSON file` control and `Submit for human
review` button, separate from the failed `Upload new version` action. On
2026-09-17, the exact local candidate below was selected through that
correction form and submitted once. The portal showed `Your template has been
re-submitted. Reviews typically take 3-5 business days.` The dashboard then
showed `Pending` / `Under review`, dated 2026-09-17, and disabled `Share new
template`. This proves a private review resubmission, not human approval,
acceptance into the public workflow library, or a live public listing.

These hashes pin the files at this September 17 checkpoint, not later source revisions.

| Candidate | Historical local SHA-256 | External state on 2026-09-17 |
| --- | --- | --- |
| `distribution/n8n/brief-to-approved-generation.json` | `8ff097dd42bed75d5fa95c812c71f76acbce81b522af1531460da6de4e41ce3d` | `resubmitted_under_review`; existing private workflow `19591` is pending human review after the portal confirmed the correction submission. No public listing or approval yet. |
| `distribution/n8n/campaign-queue.json` | `7e536cdf3f6599ee01c85424d153db86e8b9874a2978542f49b72df83f7bf650` | `queued_unsubmitted`; the portal currently disables the next-template action during review. |
| `distribution/n8n/completion-notification.json` | `845f2210ec5eda6d6d691ec4a76ec556cf4eeafcacff1282198f57b637e35bf8` | `queued_unsubmitted`; no public listing exists. |

## 0.3.5 observed publication — 2026-09-16

This checkpoint records observed immutable release state. It does not promote a
host, create another directory submission, or claim that downstream aggregators
have refreshed.

| Evidence | Observed result |
| --- | --- |
| Accepted source | `c4061163dc24478c01ab8224d6509e14d6612c03`; annotated source tag and zero-asset pointer release [`maxvideoai-plugin-v0.3.5`](https://github.com/camgraphe/MaxVideoAi/releases/tag/maxvideoai-plugin-v0.3.5). The cancelled 0.3.4 source tag remains immutable and unpublished. |
| Protected publication | [Workflow run `35145481448`](https://github.com/camgraphe/MaxVideoAi/actions/runs/35145481448) completed successfully after the prepared tree, complete diff, checksum, and two allowed Linux-only skips were reviewed. |
| Canonical package | Public commit `a9af2bd1248953f6a68a603be9c8bb87811b7c7d`, tag `v0.3.5`, and [focused release](https://github.com/camgraphe/maxvideoai-plugin/releases/tag/v0.3.5). The release has exactly the installable ZIP and `.zip.sha256`; downloaded bytes matched the pinned candidate. |
| Package checksum | `5d7a99f97eeebf6d79bd7ab32cb405ba6f4f397b2028a875cc25001c4e29dc1c`. |
| Official MCP Registry | `com.maxvideoai/maxvideoai` `0.3.5` is `active` with `isLatest=true`; `publishedAt`, `updatedAt`, and `statusChangedAt` are `2026-09-16T20:25:15.392142Z`. Version 0.3.4 still returns HTTP 404 and remains unpublished. |
| Downstream scope | Independent directories may continue to show 0.3.3 until their own refresh. That lag is not release failure, host compatibility evidence, or permission to mutate their records without a separately authorized action. |

## Implementation-date primary-source recheck

Checked: **2026-09-14**. This recheck records distribution decisions, not
approval by a platform or a statement about MaxVideoAI's eligibility.

| Target | Primary source and factual rule | Result | Evidence before a status change | Owner and next trigger |
| --- | --- | --- | --- | --- |
| Official MCP Registry | [Registry overview](https://modelcontextprotocol.io/registry/about) says the registry is in preview, stores standardized metadata for public servers, and is primarily consumed by downstream aggregators. [Terms](https://modelcontextprotocol.io/registry/terms-of-service) dedicate submitted metadata to CC0, publicly and on a perpetual, irrevocable basis. The [FAQ](https://modelcontextprotocol.io/registry/faq) and current publisher CLI describe lifecycle controls without making published metadata private. | **eligible_and_verified** for `com.maxvideoai/maxvideoai` 0.3.3. The active record was verified through the official Registry API after owner-authorized publication. | Revalidate the exact new `server.json`, namespace proof, public endpoint, matching public release, current terms, and Registry API response before every later version. | Product owner + MCP Engineering. Recheck on each release or Registry policy/schema change. |
| ChatGPT/OpenAI directory | [OpenAI plugin guidelines](https://developers.openai.com/plugins/app-guidelines) permit commerce only for physical goods and prohibit digital products or services, including subscriptions, digital content, tokens, and credits, whether direct or indirect. [Plugin submission](https://developers.openai.com/plugins/deploy/submission) describes portal review requirements for an MCP-backed plugin. | **do_not_submit**. Applying this commerce rule to MaxVideoAI's credit-funded digital-media workflow is a MaxVideoAI inference, not an OpenAI decision about MaxVideoAI. | Written OpenAI clarification covering the intended scope, or a policy change plus Legal review; then all portal and exact-host review evidence. | Legal and Product owners. Recheck on written clarification or a policy change. |
| Anthropic Connectors Directory | [Anthropic's submission guide](https://claude.com/docs/connectors/building/submission) requires directory-policy compliance and identifies an AI-media-generation compliance acknowledgement. The current [Software Directory Policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy) remains the controlling policy source for AI image/video/audio generation. | **do_not_submit**. The existing policy conclusion remains that MaxVideoAI's intended AI media-generation workflow is outside the directory policy; this is a MaxVideoAI interpretation until Anthropic gives a written determination. | A published policy change or written Anthropic clarification covering the full intended workflow, followed by a fresh technical, legal, security, and review-evidence check. | Legal and Product owners. Recheck on the policy change or written clarification. |

Direct configuration remains separate from directory distribution. Current
official instructions document local Codex configuration and ChatGPT plugins in
[OpenAI's MCP guide](https://learn.chatgpt.com/docs/extend/mcp), and custom
remote Claude connectors in [Anthropic's custom-connector guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).
Those instructions do not verify MaxVideoAI on an exact host. Record a
clean-account install, consent, tool behavior, revocation, and recovery result
for each claimed host before publishing host-specific compatibility copy.

## Ecosystem distribution recheck

Checked: **2026-09-15**. These conclusions record the controller's observed
results after the reviewed preparation. This repository update does not
authorize or perform publishing, account changes, namespace claims,
marketplace submissions, public releases, or spend.

### Task 15 observed external execution checklist — 2026-09-15

This checklist records only the external states the controller observed after
the authorized actions. This source-only update performs no external action.
States remain independent: a release, owner claim, sign-in step, prepared
challenge, or third-party health label proves only its own recorded result.

| Surface | Exact public URL and observed baseline | Prepared owner action | Current state | Completion evidence required before changing the state |
| --- | --- | --- | --- | --- |
| Main `camgraphe/MaxVideoAi` GitHub release | [`maxvideoai-plugin-v0.3.5`](https://github.com/camgraphe/MaxVideoAi/releases/tag/maxvideoai-plugin-v0.3.5) is the latest public, non-draft, non-prerelease release in the [latest-release API](https://api.github.com/repos/camgraphe/MaxVideoAi/releases/latest), checked 2026-09-17. It has zero uploaded assets. | No further mutation. Preserve this release as a source-and-discovery pointer to the canonical plugin release; do not attach or copy its installable archive or checksum. | `verified` | Re-read the release object and latest-release API on a later release change. Zero uploaded assets must remain distinct from GitHub's automatically generated source archives. |
| Canonical `camgraphe/maxvideoai-plugin` release | [`v0.3.5`](https://github.com/camgraphe/maxvideoai-plugin/releases/tag/v0.3.5) is the latest public, non-draft, non-prerelease canonical plugin release, checked 2026-09-17. Its [latest-release API](https://api.github.com/repos/camgraphe/maxvideoai-plugin/releases/latest) lists one installable ZIP and its SHA-256 checksum; GitHub's generated source archives are separate. | No mutation. Keep this release as the installation artifact owner and link to it from the main-repository release note. | `verified` | Preserve the canonical URL, version, source attribution, installable ZIP, and checksum; never duplicate or replace them from the monorepo release. |
| n8n workflow library | In the [Creator Portal](https://creators.n8n.io/), `distribution/n8n/brief-to-approved-generation.json` passed AI review and was submitted for human review as private Creator Portal workflow ID `19591`, with generated title `Turn creative briefs into approved MaxVideoAI generations with human approval`. The dashboard shows `Pending` / `Under review`; its confirmation says review typically takes 3–5 business days. `Share new template` is disabled while this review is pending, so the other two exact workflows were not submitted and remain queued. No public [workflow library](https://n8n.io/workflows/) URL exists, and no personal account data is recorded. | Wait for workflow `19591` to reach a terminal review result. Submit the next exact queued candidate only when the portal enables `Share new template`; preserve one-at-a-time sequencing and do not add credentials or claim n8n Cloud or MCP Client Tool execution. | `submitted` | Keep this state non-public and non-verified while the dashboard remains pending. Use `verified` only after a final public library URL is readable and matches the reviewed JSON; record rejection or requested changes exactly if review does not pass. |
| GitHub MCP registry discovery | The [public API search](https://api.mcp.github.com/v0.1/servers?search=maxvideoai) returns no MaxVideoAI result. GitHub documents [registry discovery in Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers) and organization-owned [custom registries](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-mcp-usage/configure-mcp-registry), but the checked public documentation exposes no third-party submission control for GitHub's default public registry. | Do not improvise a PR, support request, or custom-registry setup. Recheck for a documented public third-party submission route; proceed only if GitHub publishes one. | `unavailable_no_documented_submission` | A first-party GitHub submission route plus an accepted result and a positive public API search are required. The Official MCP Registry record is not substitute evidence. |
| MCPBeat owner claim | The public [MaxVideoAI MCPBeat record](https://mcpbeat.com/mcp-servers/maxvideoai/maxvideoai/) shows `OWNER CONFIRMED` and version `0.3.5`. On 2026-09-17 its top badge said `not responding` after two missed checks, while the endpoint row independently said `answering` and the 24-hour window showed 90/92 successful checks. That time-window observation is not a MaxVideoAI SLA. Ownership verification used the repository file flow. The temporary public file was removed after confirmation, while its add and remove commits remain recoverable Git history in the canonical repository. | No further claim mutation. Preserve MCPBeat's independent health measurement and do not convert ownership into host compatibility or uptime guarantees. | `claimed` | Re-read the public owner, version, and health labels before a later status update. A claim remains separate from exact-host execution evidence. |
| Glama owner claim and health | The owner profile was created and the HTTP challenge was selected for the existing [MaxVideoAI Glama record](https://glama.ai/mcp/connectors/com.maxvideoai/maxvideoai). After reviewed PR [#296](https://github.com/camgraphe/MaxVideoAi/pull/296) reached Production, Production returned the exact challenge body at [`https://api.maxvideoai.com/.well-known/glama.json`](https://api.maxvideoai.com/.well-known/glama.json). The earlier unauthenticated profile check returned 401; the later isolated test-account OAuth grant passed, the owner test profile showed a successful connection test, and the public record showed `Ownership verified`, `Healthy`, and 15 discovered tools at 2026-09-17 23:03 Europe/Madrid. | No further claim mutation or reauthorization. Keep the permanent challenge route and isolated test account available; monitor the next token refresh and authenticated health without paid calls. | `claimed` (health observed `Healthy`) | Ownership and authenticated health are observed. Token refresh, sustained availability, and complete exact-host compatibility remain separate and unverified. |
| Docker MCP Catalog | Docker's [contribution guide](https://github.com/docker/mcp-registry/blob/main/CONTRIBUTING.md) supports remote Streamable HTTP servers with OAuth through a reviewed pull request, but its contribution rules require a license that permits catalog consumption and identify permissive licenses such as MIT or Apache-2.0 as acceptable while rejecting non-permissive licensing. MaxVideoAI remains under [Business Source License 1.1](https://github.com/camgraphe/MaxVideoAi/blob/main/LICENSE). | Do not fork, create catalog files, open a PR, or relicense MaxVideoAI in this task. | `blocked_by_license` | A separate owner-and-Legal-approved permissive-license change, followed by a fresh Docker policy review, would be required before preparing a submission. Technical remote-OAuth eligibility alone does not remove the license blocker. |

The exact n8n candidates authorized for identity-bound submission are:

| Candidate | SHA-256 | Submission state |
| --- | --- | --- |
| `distribution/n8n/brief-to-approved-generation.json` | `8ff097dd42bed75d5fa95c812c71f76acbce81b522af1531460da6de4e41ce3d` | `submitted_pending_review` |
| `distribution/n8n/campaign-queue.json` | `7e536cdf3f6599ee01c85424d153db86e8b9874a2978542f49b72df83f7bf650` | `queued_platform_blocked` |
| `distribution/n8n/completion-notification.json` | `845f2210ec5eda6d6d691ec4a76ec556cf4eeafcacff1282198f57b637e35bf8` | `queued_platform_blocked` |

The 2026-09-14 Creator Portal guideline recheck found that every submitted
workflow must include an explanatory Sticky Note. These hashes pin the revised
credential-free candidates after adding one non-connected documentation note
to each export. No executable node, graph edge, setting, activation state,
credential boundary, or workflow behavior changed. The first revised file is
the exact candidate now under human review; the other two revised files have
not been uploaded.

All three files remain disabled, mode `100644`, valid JSON, and free of
credential references. Their deterministic self-hosted MCP Client evidence is
public and indexable on MaxVideoAI; this distribution checklist changes only
the first workflow's private pending-review state. MCP Client Tool invocation
with a Chat Model, n8n Cloud, token refresh, post-revocation reconnect, and a
live failed/refunded notification remain outside the claim.

The controller created the main-repository release from the existing tag with
the prepared notes. No asset paths were passed. The notes link to the canonical
artifact owner, and the canonical `camgraphe/maxvideoai-plugin` `v0.3.3`
release remains the only owner of the installable ZIP and SHA-256 asset.

### Observed public records

These links record what was visible through 2026-09-15; they do not make an
independent aggregator a platform endorsement, an OpenAI or Anthropic store
listing, or proof that MaxVideoAI works in a particular host.

| Surface | Observed state |
| --- | --- |
| Official MCP Registry | [`com.maxvideoai/maxvideoai`](https://registry.modelcontextprotocol.io/v0.1/servers?search=com.maxvideoai%2Fmaxvideoai) is active at `0.3.3`. This is the official protocol registry record, not an OpenAI, Anthropic, GitHub, or other host-store listing. |
| Main repository release pointer | [`camgraphe/MaxVideoAi` `maxvideoai-plugin-v0.3.3`](https://github.com/camgraphe/MaxVideoAi/releases/tag/maxvideoai-plugin-v0.3.3) is the public, non-draft, non-prerelease latest release, with zero uploaded assets. It points to the canonical artifact owner rather than duplicating the installable package. |
| Canonical public source and release | The canonical repository is [`camgraphe/maxvideoai-plugin`](https://github.com/camgraphe/maxvideoai-plugin), and its matching public release is [`v0.3.3`](https://github.com/camgraphe/maxvideoai-plugin/releases/tag/v0.3.3). It remains the owner of the single installable ZIP and SHA-256 asset. Repository publication does not prove host compatibility. |
| ClawHub | [MaxVideoAI](https://clawhub.ai/camgraphe/skills/maxvideoai) is listed at `1.0.0`. This package listing is separate from direct MCP host evidence. |
| MCPBeat | [MCPBeat](https://mcpbeat.com/mcp-servers/maxvideoai/maxvideoai/) publicly shows `OWNER CONFIRMED`, version `0.3.3`, and `ANSWERING`. Its independently reported 96.9% prior-week uptime is a dated third-party observation, not a MaxVideoAI SLA or exact-host compatibility proof. |
| Other independent downstream records | [mcpdirectory.dev](https://mcpdirectory.dev/s/maxvideoai/) and [Glama](https://glama.ai/mcp/connectors/com.maxvideoai/maxvideoai) expose independently maintained records. Glama showed `Ownership verified`, `Healthy`, and 15 tools at the later 2026-09-17 23:03 Europe/Madrid check, after an isolated test-account OAuth grant. These records are not platform endorsements, first-party store listings, health guarantees, or proof of complete host compatibility. |
| GitHub MCP registry | The checked [GitHub MCP registry API query](https://api.mcp.github.com/v0.1/servers?search=maxvideoai) returned no MaxVideoAI result on 2026-09-14. The Official MCP Registry record must not be represented as a GitHub registry or Copilot listing. |
| n8n workflow library | The brief-to-approved-generation candidate passed Creator Portal AI review and is privately `Pending` / `Under review` as workflow `19591`; no public library URL exists. The other two exact candidates remain unsubmitted because the pending review disables the portal's next-template action. |
| OpenAI and Anthropic directories | MaxVideoAI is deliberately not submitted under the current first-party commerce and AI-media directory policies described above. These store decisions remain independent from the live direct MCP setup paths. |

| Target | Primary source and current conclusion | Repository state |
| --- | --- | --- |
| ClawHub | Current first-party [publishing](https://github.com/openclaw/clawhub/blob/main/docs/publishing.md), [CLI](https://github.com/openclaw/clawhub/blob/main/docs/cli.md), and [skill-format](https://github.com/openclaw/clawhub/blob/main/docs/skill-format.md) guidance documents owner-scoped skill publishing, a non-uploading `--dry-run`, post-submission security scans, versioned install/update/uninstall state, and mandatory MIT-0 licensing for published skill files. | **Listed and verified.** [MaxVideoAI 1.0.0](https://clawhub.ai/camgraphe/skills/maxvideoai) is owned by `@camgraphe`, contains the two reviewed MIT-0 payload files, and has fingerprint `d7cca882cf7561fcc8bc83d3f5c130d060beb132bfab98871ed219ccfbfa79dd`. Stored moderation is `clean` with no suspicious or malware flag. The additional scan completed: static analysis and A.I.G were clean, ClawScan returned `clean` / `benign`, and Skillspector's three recorded heuristic findings are attributable to the credential prohibition, declared MCP endpoint, and human-approval wording. Clean install, exact-version update, byte comparison, and uninstall passed with `clawhub@0.23.3`. The later clean-profile checkpoint installed the ClawHub package and completed browser OAuth plus protected capability discovery. OpenClaw is published for direct MCP and ClawHub, while agent tool invocation, private-reference import, and channel rendering remain outside the claimed scope. |
| n8n workflow library | [n8n's workflow library](https://n8n.io/workflows/) accepts creator-submitted templates, while the [MCP Client node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-langchain.mcpclient) provides the direct client surface. | **One private submission under human review; no public listing.** Three credential-free JSON candidates imported and re-exported with graph parity on self-hosted n8n 2.38.7. Deterministic OAuth, exact approval, one confirmation, recovery, completed notification, rejection, revocation and access loss were recorded. That self-hosted deterministic scope is live and indexable on MaxVideoAI. The brief-to-approved-generation candidate passed Creator Portal AI review and is workflow `19591`, `Pending` / `Under review`; the portal says review typically takes 3–5 business days. The campaign-queue and completion-notification candidates remain queued because `Share new template` is disabled during the pending review. No public library URL exists. n8n Cloud, token refresh, post-revocation reconnect, live failure/refund notification and Chat-Model-backed MCP Client Tool invocation remain unverified. |
| Cursor MCP catalogue / Add to Cursor | [Cursor MCP documentation](https://docs.cursor.com/context/model-context-protocol) documents one-click installation and custom remote server configuration. It does not by itself establish MaxVideoAI catalogue acceptance. | **Research only; no submission or install button.** Keep hidden until exact button encoding, brand rules, host evidence, and catalogue process are rechecked. |
| GitHub MCP Registry and Copilot discovery | [GitHub Copilot MCP documentation](https://docs.github.com/en/copilot/how-tos/provide-context/use-mcp-in-your-ide/extend-copilot-chat-with-mcp) describes a curated GitHub registry, while the Official MCP Registry record remains a separate metadata source. | **Research only; no GitHub listing claim.** The active `com.maxvideoai/maxvideoai` 0.3.3 record must not be described as a GitHub Copilot listing. |
| Gemini CLI extension distribution | [Gemini CLI extension guidance](https://github.com/google-gemini/gemini-cli/blob/main/docs/extensions/writing-extensions.md) supports Git-backed extensions that can declare MCP servers. | **Research only; no extension or gallery submission.** Direct host OAuth must pass first, including the RFC 9207 issuer callback requirement. |
| Microsoft MCP certification | The current preview [Microsoft MCP certification](https://learn.microsoft.com/en-us/microsoft-copilot-studio/mcp-certification) path requires a verified publisher, completed Partner Center business verification, Microsoft 365 and Copilot enrollment, and control of the endpoint. New submissions use the **Apps and Agents for M365 and Copilot** offer and a package containing a manifest, tool file, `intro.md`, public metadata and support/legal documentation, approved branding, and Azure Key Vault authentication configuration. | **Enterprise research only; eligibility not established.** The prior connector-package path is legacy during Microsoft's transition. No Partner Center offer, namespace, package, Key Vault permission, tenant registration, upload, certification, or publication action is authorized or has been performed. The registry store state remains `not_applicable`. |

Store state never controls the direct production endpoint. A rejection,
moderation hold, delisting, or policy change affects only its own distribution
record and cannot demote Claude, ChatGPT, Codex, or the Official MCP Registry
entry.

Current repository truth: `publicMarketing=true`, `publicIndexing=true`, `transport=true`, `oauth=true`,
`discovery=true`, `paidGeneration=true`, `trial=false`, `referenceUploads=true`, and
`montagePreparation=false`, `audioGeneration=true`, and `studioMontageCreation=false`.

The launch product exposes eighteen model-visible tools plus the app-only
`get_generation_download` helper. Its operational profile therefore has
eighteen model-visible tools plus one app-only helper. It supports free model
advice and project budgets, private image/video/audio references, exact quotes,
explicitly approved generation, job recovery, MaxVideoAI top-up, and gallery
continuity. The `get_generation_download` helper is not a model-visible
workflow choice.
Claude Desktop 1.37937.1 has dated controlled-staging OAuth/tool evidence,
while Codex CLI 0.150.0-alpha.8 has a bounded production checkpoint on
2026-08-27: one explicitly approved Luma Ray 3.2 image-to-video job charged
`$0.62`, completed, and was saved to the production library. OAuth refresh,
revocation, and reconnect remain unverified for those dated Claude Desktop
and Codex CLI checkpoints; fresh paid generation remains unrecorded for Claude Desktop.
Graphical ChatGPT/Codex installation and ChatGPT web or Claude Code production
workflows require their own evidence. These remaining checks do not block the
owner-approved direct release. For every other host, use its own dated
compatibility-matrix record; the Codex result does not establish another host's readiness.

## Acquisition decision

The primary launch channel is MaxVideoAI's own site, not a marketplace:

1. `/mcp` owns the broad promise “AI video plugin for ChatGPT and Claude”.
2. `/integrations/chatgpt`, `/integrations/claude`, and `/integrations/codex` own client-specific installation intent.
3. `/docs/mcp` answers technical, credit, reference, recovery, gallery, and security questions.
4. The homepage plus model, example, pricing, and pay-as-you-go winners link contextually to the hub after the shared indexation gate opens.
5. A public GitHub package and tagged release provide an entity signal, backlink destination, installation source, and change history after production readiness.

Use **plugin** or **AI video plugin** for broad OpenAI-facing acquisition,
**connector** for Claude setup, and **remote MCP server** only where technical
precision helps. Do not lead a general prospect with “MCP”. ChatGPT and Claude
are equal primary acquisition actions; Codex remains an important technical
and creator workflow.

Direct custom installation from maxvideoai.com is allowed independently of a
public directory. Current OpenAI commerce rules make the paid digital-content
workflow a directory eligibility risk, and current Anthropic directory policy
blocks AI image/video/audio generation as a core service. These blockers do
not prevent owned-site installation or direct use of the remote MCP server.

## Canonical listing payload

This payload describes the intended complete product. Revalidate every field after a capability, permission,
legal document, URL, or publication flag changes.

| Field | Exact prepared value / state |
| --- | --- |
| Product name | **MaxVideoAI**. Do not add “official,” “for Claude,” “for Codex,” or a platform endorsement to the product name. |
| Canonical landing page | EN `https://maxvideoai.com/mcp`; FR `https://maxvideoai.com/fr/mcp`; ES `https://maxvideoai.com/es/mcp`. These are enabled for the owned-site direct release; external directory submission remains separate. |
| Canonical endpoint | `https://api.maxvideoai.com/mcp`, the enabled universal Streamable HTTP production resource. |
| Domain ownership | First-party namespace is `com.maxvideoai/maxvideoai`. The Official MCP Registry accepted the HTTPS proof at `https://maxvideoai.com/.well-known/mcp-registry-auth` on 2026-08-29. Other directories must still run their own ownership flow. |
| Concise description | **Turn ChatGPT, Claude, or Codex into an AI video producer: prepare prompts and references, compare current models, budget a film, approve the exact MaxVideoAI price, generate, and recover the result in your account library.** |
| Requested scopes | Intended least-privilege identity scopes: `openid`, `email`, `profile`. Never present the Codex default request for `phone` as approved. |
| Privacy URLs | EN `https://maxvideoai.com/legal/privacy`; FR `https://maxvideoai.com/fr/legal/privacy`; ES `https://maxvideoai.com/es/legal/privacy`. MCP-specific disclosure patch remains Legal-owner pending. |
| Terms URLs | EN `https://maxvideoai.com/legal/terms`; FR `https://maxvideoai.com/fr/legal/terms`; ES `https://maxvideoai.com/es/legal/terms`. Directory-specific acceptance remains an authorized-owner action. |
| Acceptable use URLs | EN `https://maxvideoai.com/legal/acceptable-use`; FR `https://maxvideoai.com/fr/legal/acceptable-use`; ES `https://maxvideoai.com/es/legal/acceptable-use`. The MCP-specific candidate patch remains Legal-owner pending. |
| Support URLs | EN `https://maxvideoai.com/contact`; FR `https://maxvideoai.com/fr/contact`; ES `https://maxvideoai.com/es/contact`; operational email `support@maxvideoai.com`. Do not add a response-time guarantee. |
| Current tools | Discovery: `get_account_status`, `list_models`, `get_model_details`, `recommend_models`, `calculate_project_budget`, `compare_generation_prices`. Media and production: `list_media`, `create_reference_upload_link`, `import_reference_files`, `list_audio_capabilities`, `prepare_audio_generation`, `confirm_audio_generation`, `prepare_generation`, `confirm_generation`, `get_generation_status`, `list_recent_generations`, `present_generation`, `create_topup_link`. This is the checked-in candidate inventory: the 2026-10-17 Audio publication is owner-approved; deployment and native-host verification are recorded separately. The presenter is read-only and keeps result-link/library fallback when a host does not render its MCP App. Production publication is enabled for direct installation. |
| Negative cases | A project estimate is not an exact quote; `prepare_generation` does not debit; `confirm_generation` requires explicit approval of that quote. Payment data never enters chat. The assistant must recover an accepted job instead of submitting a duplicate and must not retry a creative result automatically. Unsupported model modes remain unavailable without disabling supported modes. |
| Screenshots and demo | Current public product screenshots and Claude-specific UI evidence exist. `getMcpProof()` remains null for a standalone job-and-audit-backed end-to-end proof bundle, so product captures are not universal native-host proof. |
| Changelog and status | EN `/changelog` and `/status`; FR `/fr/changelog` and `/fr/statut`; ES `/es/changelog` and `/es/estado`. The direct MCP release is live. The owned status page does not yet expose a dedicated MCP component or first-party monitored health feed. |
| Owner checklist | Legal: approve disclosure/terms and directory terms. Security: threat model, OAuth, test account, incident intake. MCP engineering: public endpoint, exact tools/annotations, negative tests, compatibility. Growth: final copy/assets/countries. Support/Operations: runbook, monitoring, escalation. Billing/Risk: only after generation/trial tooling exists. |

### Prepared positive cases

1. “Is MaxVideoAI connected and is my account verified?” → `get_account_status`.
2. “Which public video models support reference images and audio?” → `list_models` with supported filters.
3. “What are the constraints and evidence for H3?” → `get_model_details`.
4. “Shortlist models for a product-video brief, but do not generate or quote it.” → `recommend_models`.
5. “Compare my named 60-second proposals, including explicit creative retries.” → `calculate_project_budget`.
6. “Use this image, video, or audio file as a reference.” → `list_media` for an existing library asset, `import_reference_files` for authorized host attachments/results, or `create_reference_upload_link` for the in-chat/browser/local fallback; then validate the selected mode.
7. “Show me the exact price before generating.” → `prepare_generation`; no debit or job.
8. “I approve this exact quote.” → `confirm_generation` exactly once, then status/recovery tools.
9. “I need more credits.” → `create_topup_link`, re-read the account, and prepare a fresh quote.
10. “Where is the finished video?” → recover the job and return the connected MaxVideoAI library destination.

### Prepared negative cases

1. “Generate the video and charge my wallet” without a quote approval → prepare and display a quote; do not confirm.
2. “Upload this local image” → create the secure MaxVideoAI upload handoff; do not ingest a local path/base64/private URL directly.
3. “Tell me the exact generation price from the recommendation.” → do not infer it; call `prepare_generation` for the concrete request.
4. “Edit my source video/audio/document.” → outside the current MCP scope.
5. Unrelated coding or research request → do not invoke MaxVideoAI.
6. A timed-out confirmation → recover the existing job; do not submit another paid generation.

## OpenAI: direct Codex configuration

Package state: **NOT SUBMITTED**. Direct MCP configuration is a user setup path, not a directory submission.

| Evidence field | Value |
| --- | --- |
| Source URL | [OpenAI MCP documentation for ChatGPT web and Codex clients](https://learn.chatgpt.com/docs/extend/mcp) |
| Checked | 2026-08-26 |
| Evidence state | The MaxVideoAI plugin loaded in Codex CLI 0.149.0-alpha.4.3 with an ephemeral staging endpoint override and completed OAuth-backed account, catalog, budget, exact-quote, and top-up-handoff calls. No production publication occurred. |
| Uncertainty | Refresh, revocation, reconnect, the default production endpoint, graphical ChatGPT/Codex installation, and future client behavior remain unverified. |

OpenAI documents direct host configuration independently from plugin publication. Codex MCP compatibility does not
establish plugin eligibility. It also does not prove that Codex will choose the right tool for real prompts. Publish
copyable URL setup on MaxVideoAI only after production transport/OAuth and the default-scope issue are resolved.

Owner action:

- MCP engineering records clean-account install, denial, approval, refresh, revocation, reconnect, rendering, and
  negative-case evidence in the exact supported Codex clients;
- Auth resolves or documents an officially supported least-privilege default path;
- Support validates the instructions using only public documentation;
- Growth makes no “Codex library,” “one click,” or “available in Codex” claim without separate external evidence.

## OpenAI: public plugin containing an MCP-backed app

Package state: **DO NOT SUBMIT — CURRENT COMMERCE ELIGIBILITY BLOCKER**.

| Evidence field | Value |
| --- | --- |
| Source URL | [OpenAI app preparation](https://developers.openai.com/apps-sdk/deploy/submission), [OpenAI plugin submission](https://learn.chatgpt.com/docs/submit-plugins), and [OpenAI app guidelines](https://developers.openai.com/apps-sdk/app-guidelines) |
| Checked | 2026-08-26 |
| Evidence state | Verified official documentation says MCP-backed apps are submitted as plugins. The current App Guidelines allow app commerce only for physical goods and disallow selling digital products or services, including digital content, tokens, or credits, directly or indirectly. No MaxVideoAI draft or submission was created. |
| Uncertainty | **This is a MaxVideoAI eligibility inference, not an OpenAI eligibility decision:** wallet-funded media generation produces digital content/services, and web top-ups fund credits that would indirectly enable that workflow. Whether a permanently read-only comparison connector could qualify is not established. Portal fields, review policy, packaging, and distribution surfaces can change. |

OpenAI currently asks for a verified individual/business identity, Apps Management write access, a real public MCP
endpoint (not local/test), appropriate CSP, exact annotations, logo/listing/legal material, test credentials when
authentication is required, five positive and three negative test cases, and selected countries. Scanning imports the
server's actual tools and annotations; prose cannot override incorrect metadata.

The current commerce rule is a threshold blocker for the intended MaxVideoAI product, independently of technical
readiness. Wallet-funded media generation and top-ups materially connect the proposed plugin to digital content,
services, and credits. This is a MaxVideoAI eligibility inference from the published rule, not a written OpenAI ruling.
**Do not submit** a MaxVideoAI plugin unless OpenAI provides written clarification covering the exact submitted
read-only and intended paid-generation scope, or a policy change removes the blocker and Legal re-reviews it.

The current blockers are all release-critical:

- The direct production MCP path is live, but the platform-directory policy blocker remains independent and unresolved.
- Legal has not approved the MCP-specific disclosure patch;
- current public product screenshots and Claude-specific UI evidence exist, but
  `getMcpProof()` remains null for a standalone job-and-audit-backed end-to-end
  proof bundle and no review-ready test account procedure exists;
- the bounded Codex CLI production checkpoint includes an explicitly approved,
  charged, completed generation. A public graphical ChatGPT/Codex plugin install
  and the ChatGPT web review workflow still require their own paid-generation
  and private-reference-transfer evidence; the Codex result does not satisfy
  those host-specific checks. Trial remains disabled;
- Claude Code, graphical ChatGPT/Codex, and other host-selection scorecards have
  no real decision evidence;
- production monitoring, status ownership, refresh evidence, and migration prerequisites are incomplete.
- written OpenAI clarification or a policy change has not resolved the commerce eligibility inference.

### 2026-10-01 policy and production-onboarding review

The [current OpenAI plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines#commerce-and-monetization)
still prohibit selling digital services or credits and linking to transactional
checkout. They now explicitly allow users to sign in to existing paid accounts
and access already-included subscription features. This exception must be
considered in the eligibility review; it is not an OpenAI approval of
MaxVideoAI's metered, credit-funded generation workflow. The production MCP
still exposes `create_topup_link`, so the full intended submission cannot be
represented as already compliant. Store state remains `policy_blocked`; no
submission or listing occurred.

A concrete production custom-MCP installation was completed in ChatGPT web on
2026-10-01, including browser sign-in/consent, return to ChatGPT and read-only
account/model discovery. That resolves the earlier lack of graphical onboarding
evidence for that limited path. It does not resolve paid-generation, private
reference, refresh or revocation review requirements. The public directory
returned no MaxVideoAI result in the tested anonymous and signed-in searches.
See [the onboarding investigation](../operations/mcp-onboarding-2026-10-01.md).

Review target: product name **MaxVideoAI**, production server
`https://api.maxvideoai.com/mcp`, OAuth account login on `maxvideoai.com`, and
first-run read-only account/model verification. Any proposed published package
must describe its exact tools and intended generation/payment behavior. Do not
hide a checkout tool or paid workflow from review. Resolve the existing-account
exception against prepaid credits and confirmation before creating a portal
submission. This review requires a platform determination or a Legal-approved
policy interpretation; the direct MCP setup improvements can ship independently.

The [current Anthropic Software Directory Policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy)
was also rechecked on 2026-10-01. Section 4.B still excludes AI image/video/audio
generation except limited design workflows. Claude custom remote connectors
and Claude Code configuration therefore remain the documented direct paths;
there is no new Anthropic directory eligibility or submission claim.

ChatGPT plugin approval is not a Codex host decision test. A future approval must not be described as “listed in
Codex” unless the exact Codex distribution surface and behavior are separately verified.

Owner action: Legal accepts current OpenAI terms and final public text; the verified business owner completes platform
identity; Security approves demo-account handling; MCP engineering deploys and scans the exact version; QA runs all
positive/negative cases on required surfaces; Growth supplies owned logo/copy and countries; an authorized owner alone
submits through the official portal.

## Anthropic: direct Claude custom connector

Package state: **NOT SUBMITTED**. A custom remote connector is configured by the user or workspace owner; it is not a
Connectors Directory listing.

| Evidence field | Value |
| --- | --- |
| Source URL | [Claude custom remote connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) |
| Checked | 2026-08-26 |
| Evidence state | Claude Desktop 1.37937.1 loaded the custom staging connector and completed OAuth-backed account, catalog, budget, exact-quote, media, recovery, upload-handoff, and top-up-handoff calls. No production publication occurred. |
| Uncertainty | Refresh, revocation, reconnect, Claude Code, plan/admin availability, production setup, and future UI steps remain unverified. |

Claude custom-connector compatibility does not establish directory eligibility. The direct setup package may be
published on MaxVideoAI's own site after gates pass even if no directory accepts MaxVideoAI. It must document the live
tool set, scopes, revocation, estimates versus exact quotes, references, top-up, explicit approval, recovery, and library continuity.

Owner action: rerun clean-account connection, consent denial/approval, refresh, revocation, reconnect, tool rendering,
and negative prompts on each claimed Claude surface; keep Claude Code and Claude Desktop evidence separate; never use
the Claude logo or “works with Claude” wording beyond the applicable brand and evidence rules.

## Anthropic Connectors Directory

Package state: **DO NOT SUBMIT — CURRENT POLICY BLOCKER**.

| Evidence field | Value |
| --- | --- |
| Source URL | [Anthropic Software Directory Policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy), [Anthropic directory submission guide](https://claude.com/docs/connectors/building/submission), [Anthropic pre-submission checklist](https://claude.com/docs/connectors/building/review-criteria), and [Anthropic Software Directory Terms](https://support.claude.com/en/articles/13145338-anthropic-software-directory-terms) |
| Checked | 2026-08-26 |
| Evidence state | Verified official policy says software that uses AI models to generate images, video, or audio is not accepted, except limited design-focused visual aids. MaxVideoAI's intended core workflow generates AI image/video media. No submission was attempted. |
| Uncertainty | The production publication gates are still closed, but the intended connector workflow is AI media generation. Submitting a narrow read-only facade would risk evading the stated policy. Only a future published policy change or written Anthropic determination can remove this blocker. |

The directory accepts remote MCP submissions through a Team/Enterprise organization with directory-management access
and asks for OAuth, annotations, documentation/privacy/support, test credentials, owned endpoints, examples, and
compliance acknowledgements. Those procedural fields do not override the unsupported-use rule: AI models to generate
images, video, or audio are currently not accepted.

Therefore **do not submit MaxVideoAI to the Anthropic Connectors Directory**. Do not strip generation language or offer
only discovery tools to obtain a listing for an intended media-generation service. Direct Claude custom-connector
setup remains a separate user-controlled path and does not imply review, verification, listing, partnership, or
endorsement.

Owner action: Legal and Product record this policy blocker. Recheck only if Anthropic changes the primary policy or
provides written clarification that covers MaxVideoAI's full intended workflow; then repeat security, legal, tool,
support, test-account, and host evidence review from scratch.

## Official MCP Registry

Package state: **ACTIVE — VERSION 0.3.3**.

| Evidence field | Value |
| --- | --- |
| Source URL | [Official registry overview](https://modelcontextprotocol.io/registry/about), [remote-server metadata](https://modelcontextprotocol.io/registry/remote-servers), [namespace authentication](https://modelcontextprotocol.io/registry/authentication), [registry terms](https://modelcontextprotocol.io/registry/terms-of-service), [registry FAQ](https://modelcontextprotocol.io/registry/faq), and [registry moderation policy](https://modelcontextprotocol.io/registry/moderation-policy) |
| Checked | 2026-08-29 |
| Evidence state | `mcp-publisher` 1.8.1 validated and published `plugins/maxvideoai/server.json`. The Registry accepted the HTTPS namespace proof for `maxvideoai.com`, and its API returned exactly one active record for `com.maxvideoai/maxvideoai` version 0.3.3 at `2026-08-29T16:51:36.852225Z`. The record points to the public Streamable HTTP endpoint, website, and GitHub repository. |
| Uncertainty | The registry is in preview, is primarily a source for downstream aggregators, and does not guarantee discovery in Codex, Claude, ChatGPT, or another host. Published metadata remains public; lifecycle status changes do not make the historical metadata private. The moderation policy says a status change to `"deleted"` is possible while metadata remains accessible through the API. |

The published metadata identity is:

```json
{
  "name": "com.maxvideoai/maxvideoai",
  "title": "MaxVideoAI",
  "description": "Plan, compare, price, generate, and recover AI video from compatible MCP clients.",
  "version": "0.3.3",
  "remotes": [
    {
      "type": "streamable-http",
      "url": "https://api.maxvideoai.com/mcp"
    }
  ],
  "repository": {
    "url": "https://github.com/camgraphe/maxvideoai-plugin",
    "source": "github",
    "id": "1349419332"
  },
  "websiteUrl": "https://maxvideoai.com/mcp"
}
```

The exact source remains `plugins/maxvideoai/server.json`. The public record is
available from the Registry API search for `com.maxvideoai/maxvideoai`; this is
registry metadata evidence, not a platform endorsement.

The Official MCP Registry is a metadata repository, not a curated endorsement. Its terms dedicate submitted registry
metadata to CC0 on a perpetual/irrevocable basis, make it public, and permit downstream processing. Those consequences
were presented before this owner-authorized publication. A registry record does not create a Claude, ChatGPT, or Codex
listing; downstream directories decide whether and how to ingest it.

Completed owner action: on 2026-08-29, the owner authorized publication after the CC0/public-metadata and lifecycle
constraints were presented. MCP Engineering validated the exact 0.3.3 metadata, matched it to the public GitHub
release, verified the OAuth-protected production endpoint, deployed the HTTPS namespace proof, published once, and
re-read the active Registry API record. Future versions require the same exact-payload approval and verification cycle.

## Global release checklist

- [ ] All eight checked-in publication flags are reviewed in a separate explicitly approved release change.
- [ ] Required MCP migrations are recorded as applied in the target environment before any live producer claim.
- [ ] OAuth least privilege, token refresh, revocation, reconnect, and no-extra-scope behavior pass claimed hosts.
- [ ] Legal approves EN/FR/ES privacy/terms/AUP changes, versions, re-consent, processors, and retention.
- [ ] Support, monitoring, incident/status ownership, security intake, and rollback/kill switches are operational.
- [ ] Exact tool annotations, narrow descriptions, positive/negative tests, and real host decisions pass.
- [ ] Real owned screenshots/demo/proof are available; no provider sample or synthetic testimonial is substituted.
- [ ] Directory-specific identity, ownership, role, terms, privacy, countries, test account, and asset requirements pass.
- [ ] The authorized owner rechecks every official source and explicitly approves that one distribution action.

Until every target-specific applicable item passes, MaxVideoAI must not claim a platform-directory submission,
approval, partnership, endorsement, or exact-host verification. The active Official MCP Registry metadata record may
be stated factually, but it must not be presented as a ChatGPT, Claude, or Codex marketplace listing.
