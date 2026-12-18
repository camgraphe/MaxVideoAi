# Generation reference inputs

Load this reference after the model and mode are selected and the request uses
an image, video, or audio reference.

Always read the selected live mode details. Follow its canonical reference
roles, media kinds, counts, size limits, and combined duration limits. If it
reports `assetRequired: true`, or its `assetRequiredWhen` condition matches the
chosen settings, select a private MaxVideoAI asset. Do not infer requirements
from a familiar mode name.

- `t2v` is text to video and normally has no media source.
- `i2v` follows the live frame roles and reference requirements. When the mode
  permits a first frame, a last frame, or both, preserve the supplied frame roles.
- `i2v_standard` is a distinct image-to-video route, not image editing. Treat
  its price as live data from the current quote, not as a permanent tier.
- `ref2v` uses only the supported image, video, and audio reference types.
- `fl2v` requires first and last frame images in their canonical roles.
- `v2v` uses a source video and the optional guide kinds the mode supports.
  Include additional videos when the live reference roles allow them.
- `r2v` preserves the user's authored order for reference videos.
- `extend` preserves the user's authored order for source clips and any allowed
  additional references.
- `a2v` follows verified source audio.
- `retake` replaces a selected part of a verified source clip.
- `reframe` changes the canvas of a verified source clip.

A portrait guide can keep a speaker recognizable across settings. Keep the
reference order and identify which image guides the subject and which guides
the location. `imageOnlyBudgetRole` is exclusive to budget estimates. For
generation always use actual owned assets and the selected mode's live roles.

For edits, honor `durationPolicy`. When the source dictates timing or framing,
omit unsupported overrides. For competing looks select the same original each
time. For an intentional continuation check `extensionOutput`. A separate
continuation needs assembly with the preceding clip. A new generation, a
saved timeline and an exported movie each require their own live result.

For GPT Image edits, use only the returned image roles such as `source`,
`reference`, or `mask`. When the live resolution is `custom`, send both image
dimensions. For `auto`, use a private owned reference so dimensions can be
verified before quoting.

If a tool returns `REFERENCE_RIGHTS_REQUIRED`, show its account link to the user.
They accept the rules once on MaxVideoAI. After they return, retry the interrupted
step with the same references. Keep the usual explicit approval for paid generation.

When an asset is absent, prefer `import_reference_files` for user-authorized
host attachments or generated results that expose temporary file handles. Send
ordered batches of up to eight files within the selected mode's reference limits.
Use the private asset IDs directly and keep their original positions across
batches. Keep successful IDs on a partial batch and retry only failed files.

If the host cannot expose a file handle, request a short-lived upload
destination for the correct media kind. A compatible host may render an in-chat
multi-file importer. The browser page is the manual fallback. Codex and Claude
Code may create one destination per local file and run the packaged helper so
the local path never reaches the MCP server. Never publish private references
at a public URL, invent an upload URL, or depend on Computer Use. Re-list only
after the browser fallback; the in-chat importer and helper return usable IDs.
