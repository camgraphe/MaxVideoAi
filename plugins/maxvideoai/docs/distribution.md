# Distribution and installation status

Checked: **2026-12-18 UTC**. Directory policy observations retain their separate dates below.

Packaging boundary reviewed **2026-09-22**: this is a source-maintainer document,
excluded from the customer archive along with `evals/` and `AGENTS.md`. The public
archive includes the individual host installation guides. Its exact inventory
is owned by the release builder and checked independently by the bundle test.

MaxVideoAI's distributable MCP metadata names the protocol-generic endpoint
`https://api.maxvideoai.com/mcp`. This document distinguishes direct setup from
directory distribution so that an installation path is never mistaken for a
platform approval or a directory record.

## Published release — 2026-12-18 UTC

Plugin **0.3.10** is published through protected run
[50302493806](https://github.com/camgraphe/MaxVideoAi/actions/runs/50302493806),
from source `b906eee01888c27ecb9b882528fb53f8224521d2` to public commit
`95613b3a0385d3503d96e6a05a14c59f7d1581dd`.
[Canonical v0.3.10](https://github.com/camgraphe/maxvideoai-plugin/releases/tag/v0.3.10)
contains the installable ZIP and SHA-256 attachment. The downloaded archive matched
all 62 files, including the manifest covering the other 61. Its SHA-256 is
`659a652221d318641be8c45603457639a21b7858c5a6f2e2f6883538d6e7cda0`.
The [source release](https://github.com/camgraphe/MaxVideoAi/releases/tag/maxvideoai-plugin-v0.3.10)
links to that download. The Registry's [version](https://registry.modelcontextprotocol.io/v0.1/servers/com.maxvideoai%2Fmaxvideoai/versions/0.3.10)
and [latest](https://registry.modelcontextprotocol.io/v0.1/servers/com.maxvideoai%2Fmaxvideoai/versions/latest)
records matched `server.json` and reported 0.3.10 active and latest at 13:19 UTC.
The website installation command and source guides now pin this public tag.

## ChatGPT directory update — 2026-12-18 UTC

Version 0.3.32 entered review at 13:04 UTC. The public listing still served
0.3.29 at that check. Both skills passed the portal check. All 14 downloaded
files matched the submitted package, including the existing directory OAuth
binding. Its server connection was unchanged.

Both planning skills read the connected server's mode facts before proposing a
photo-only estimate. If the field is absent, give the plan and describe what
is needed for an estimate. See the bilingual scenarios in `evals/` for testing.

Validate the directory ZIP against the
[OpenAI authentication contract](https://developers.openai.com/plugins/build/plugins#configure-mcp-authentication).
The strict [MCP 1.0.0 JSON schema](https://agent-plugins.org/schemas/1.0.0/mcp.schema.json)
rejects `extensions` on a streamable HTTP server. Check the transport on an
in-memory copy without that field and separately check the original
`extensions["com.openai"].auth` against the public OAuth configuration.
Keep that field in the ZIP. Recheck implicit selection in a fresh conversation
when the reviewed version is available in ChatGPT.

## Installation checks — 2026-12-18 UTC

Codex CLI `0.177.1` installed the public Git marketplace at `v0.3.10`.
Claude Code `2.1.352` installed a clean Git clone of the same tag. The
plugin and marketplace manifests passed strict validation. Both disposable
profiles resolved `95613b3a0385d3503d96e6a05a14c59f7d1581dd`, enabled
the plugin and matched all 61 checksums. Both contained the plan and generate
skills and the generic HTTPS server. The checks stopped before sign-in.
They leave existing installations and host qualification unchanged.

In a separate Codex CLI 0.177.1 profile with 0.3.7 disabled, refreshing the
pinned marketplace kept 0.3.7. Replacing the marketplace alone left the
installed plugin unchanged. Installing from the new tag enabled 0.3.10.
The test restored the disabled state and verified every checksum. Preserve
the owner’s activation choice when helping an existing installation.

Earlier the same day the public `v0.3.9` tag installed successfully in Codex,
but its guides recommended v0.3.8 and its discovery file named 0.3.7.
From 0.3.10 the release builder pins the command and GitHub links in the
exported README and Codex guide to the package's own tag before checksumming
the files. Keep older tags intact.

Tested local ZIPs in disposable profiles outside the customer configuration.
Codex CLI `0.177.1` and `0.178.0-alpha.5` both detected the generic MCP
server in the `0.3.10` package. For the directory ZIP `0.3.31`, plugin
discovery succeeded in the test marketplace while `codex mcp list` returned
no server. On `0.177.1` a minimal example with only an empty `extensions`
object on the server entry showed the same behavior. Without that field
the diagnostic fixture showed one server. Do not remove the field from the
OpenAI package. It carries the directory OAuth binding. The package's
configuration matches the version `0.3.29` source at `93ce9f467`.
These CLI runs do not establish how ChatGPT processes the ZIP. Use a fresh
ChatGPT conversation with the reviewed server for the final host check.

## Historical published release — 2026-12-07 UTC

Plugin **0.3.9** is published through protected run
[47891932383](https://github.com/camgraphe/MaxVideoAi/actions/runs/47891932383),
from source `18f9e31bc3d81f717c7b4ef330dde6e1fd946117` to public commit
`2ce0c7b4adf89201a20ed3a7429c6b25d5ca34a0`.
[Canonical v0.3.9](https://github.com/camgraphe/maxvideoai-plugin/releases/tag/v0.3.9)
contains the verified ZIP and checksum. The downloaded archive matched SHA-256
`3e74bfd826a11bacc63c39c6743fec8a5602ea89968e73f7849042c9b685bfbe`
and contains 62 entries. The website then pinned this tag.
The generic MCP Registry record then reported 0.3.9 active and latest. This release
used the GitHub package workflow. Host installation and discovery evidence
are governed by the verified-client matrix below.

## Historical published release — 2026-10-18 UTC

Plugin **0.3.8** is published through protected run
[39171513467](https://github.com/camgraphe/MaxVideoAi/actions/runs/39171513467),
from source `1ed5e5b8223741d6f78318363ea9bf082a4328df` to public commit
`f5c401e97c917c00fb28ecece967524893a41881`.
[Canonical v0.3.8](https://github.com/camgraphe/maxvideoai-plugin/releases/tag/v0.3.8)
contains the verified ZIP and checksum. Its 60 entries and every public file
match the qualified archive, SHA-256
`f5488a96feb3b530bb2a8d1946d4bd34a6927cd38c06fa41f9018fe6b9d281e0`.
The official Registry version and latest records were read back active/latest
0.3.8 with exact authored server metadata at 22:21:22 UTC.

The workflow-capable MCP server was deployed before publication. The website
installation pin advances to the observed public `v0.3.8` in this source follow-up;
its own production delivery requires normal PR/CI gates. No existing installed
cache or host evidence status was changed. Refresh a host's connection/catalog
through its supported flow, retain known jobs and recover existing attempts first.
Package publication and deterministic tests do not prove fresh-host behavior.
No paid generation was launched. See the
[publication checkpoint](../../../docs/operations/mcp-distribution-publication-2026-10-18.md).

## Historical published release — 2026-10-05

The protected publisher completed source `a833d985a81f9d523e08917674a01f1e220337b1`
to public commit `67dfbedad6e32377287b55ba005296e73206b23a`.
[Canonical release v0.3.7](https://github.com/camgraphe/maxvideoai-plugin/releases/tag/v0.3.7)
contains the ZIP and checksum. Downloaded bytes match the qualified deterministic
archive, SHA-256 `f43ae14a709c97ef2cb07f4955ae52dc6792ec10e4ab86eeddad1fc67f4a6ff4`.
The application-repository release is a pointer, with no duplicate assets.
The official Registry record is active/latest at 0.3.7. Website installation
copy now pins the published `v0.3.7` in the source follow-up; its production
delivery remains a separate PR and CI gate. See the
[publication checkpoint](../../../docs/operations/mcp-distribution-publication-2026-10-05.md).

## Historical prepared release candidate — 2026-10-04

The observations in this section preceded the October 5 publication above.

Source package **0.3.7** is prepared locally and has not been published. A fresh
read-only check found public tags/releases through `v0.3.6`, source tags through
`maxvideoai-plugin-v0.3.6`, and official Registry versions 0.3.3, 0.3.5 and 0.3.6;
0.3.6 remains active/latest. No 0.3.7 tag, release or Registry record was found.

The package manifests, `server.json`, `VERSION` and its installation examples
move together to 0.3.7. The public website installation constant separately pins
the already published `v0.3.6` in `camgraphe/maxvideoai-plugin`. Keep that pin until
the immutable 0.3.7 focused repository tag, release and package checksums have
been published and read back successfully. The application repository's
`maxvideoai-plugin-v0.3.7` tag identifies reviewed source; it is not the customer
marketplace repository. Registry publication and server deployment remain
separate actions. Recheck version availability immediately before publication.

## Direct installation

Use the setup material on [MaxVideoAI's MCP page](https://maxvideoai.com/mcp)
for the canonical endpoint, account requirements, and current support links.
Direct setup documentation may state the available protocol and configuration
path without treating it as exact-host compatibility evidence. A direct URL is
not a directory record; named compatibility still requires a clean-account
production check of installation, consent, tool behavior, revocation, recovery,
and support reproduction.

### Direct ChatGPT configuration

The public MaxVideoAI ChatGPT guide documents the available developer-mode MCP
setup at `https://api.maxvideoai.com/mcp`, separately from the ChatGPT/OpenAI
directory. The [OpenAI MCP guide](https://learn.chatgpt.com/docs/extend/mcp)
documents that configuration surface, but exact-host evidence remains
`not-run` for MaxVideoAI. Direct setup availability does not prove ChatGPT host
compatibility; MCP Engineering must still record the client/version, consent,
tool behavior, revocation, recovery, and support reproduction before upgrading
that evidence state.

## Verified clients

No host is described here as verified for MaxVideoAI. A verified-client entry
requires dated, exact-host evidence owned by MCP Engineering; the evidence must
name the client, version, installation route, production endpoint, and the
tested account/authentication and recovery outcomes. Update this section only
when that evidence is reviewed and still current.

## Compatible MCP clients

The `server.json` metadata uses Streamable HTTP, the transport recommended in
the [official remote-server guidance](https://modelcontextprotocol.io/registry/remote-servers).
An MCP client may support that transport without being verified for MaxVideoAI.
Do not translate protocol compatibility into a named-client claim without the
verified-client evidence above.

## Directory status

- **Official MCP Registry — active at `0.3.10`.** The official API record for
  [`com.maxvideoai/maxvideoai`](https://registry.modelcontextprotocol.io/v0.1/servers?search=com.maxvideoai%2Fmaxvideoai)
  is active. This protocol registry publication is not an OpenAI, Anthropic, or
  other host-directory listing and does not prove host compatibility.
  The version and production endpoint were rechecked on **2026-12-18 UTC**. Check the exact
  public record again before release. Policy review dates below are
  separate from this registry check.
- **ChatGPT/OpenAI directory — do not submit the generic ZIP.** The
  [directory record](../../../docs/marketing/mcp-directory-submissions.md)
  documents the separate publication of version `0.3.29` on 27 November.
  On 18 December, 0.3.32 entered review while 0.3.29 remained live.
  Keep the directory endpoint, OAuth audience and commerce-free experience
  separate from the generic workflow, which supports top-up links. A further
  submission requires separate authorization.
- **Anthropic Connectors Directory — do not submit.** Anthropic's current
  Directory Policy is the source of the existing internal policy gate for the
  intended AI-media-generation service. Reconsider only after a policy change
  or written Anthropic clarification covering that full workflow.

See the [distribution matrix](../../../docs/marketing/github-distribution-matrix.md)
for owners, required evidence, canonical backlinks, and review triggers. It is
the source of truth for distribution readiness; no directory record is claimed
until its target reaches `eligible_and_verified` with recorded exact-target
evidence.

## Sources checked on 2026-09-14

- [Official MCP Registry overview](https://modelcontextprotocol.io/registry/about),
  [terms](https://modelcontextprotocol.io/registry/terms-of-service), and
  [FAQ](https://modelcontextprotocol.io/registry/faq)
- [OpenAI plugin guidelines](https://developers.openai.com/plugins/app-guidelines)
  and [plugin submission](https://developers.openai.com/plugins/deploy/submission)
- [Anthropic directory submission guidance](https://claude.com/docs/connectors/building/submission)
  and [Software Directory Policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy)
- [OpenAI MCP configuration guidance](https://learn.chatgpt.com/docs/extend/mcp)
  and [Anthropic custom-connector guidance](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
