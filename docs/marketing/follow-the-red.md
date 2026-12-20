# Follow the Red

The MCP hub and the Codex guide share an edit comparison in English, French and Spanish. Both cuts use existing MaxVideoAI footage. Codex selected the frames and assembled the MP4s locally with FFmpeg using the clips' own audio. The prompts are instructions for a new edit with the viewer's own files. The example makes no claim that another MCP client has the same local editing tools, that the footage was generated with Codex, or that three generations are free.

## Sources

The public film pages identify the source models and reference counts.

- [Passing Lane](https://maxvideoai.com/video/wan-3-passing-lane) uses Wan 3 and seven references.
- [Above the Bowl](https://maxvideoai.com/video/kling-4-0-above-the-bowl) uses Kling 4.0 and two references.
- [Ink Escape](https://maxvideoai.com/video/magi-2-ink-escape) uses MAGI-2 and six references.

## Recut

Both editions use H.264 at 1280 × 720, 24 frames per second. Intervals below are zero-based and exclude the last frame. Keep the wheel transition and the red subject leading into the fox. Preserve production sound and short audio crossfades. The two exports share the same last 128 frames of picture.

| Cut | Source | Source fps | Frames in source | Frames in edit |
| --- | --- | ---: | --- | --- |
| 10 s | Passing Lane | 30 | 26–58 | 0–26 |
| 10 s | Passing Lane | 30 | 119–174 | 26–70 |
| 10 s | Passing Lane | 30 | 365–418 | 70–112 |
| 10 s | Above the Bowl | 24 | 3–57 | 112–166 |
| 10 s | Ink Escape | 25 | 118–195 | 166–240 |
| 8 s | Passing Lane | 30 | 337–417 | 0–64 |
| 8 s | Above the Bowl | 24 | 3–57 | 64–118 |
| 8 s | Ink Escape | 25 | 118–195 | 118–192 |

## Verification

The public MP4s are the `red-10` and `red-8` entries in `frontend/components/marketing/mcp/showcase/film-sources.json`. Each cut has its own poster under `frontend/public/media/mcp/creations/`. The three source thumbnails follow the order above. Check the duration and frame count, play both edits, switch back while muted and copy the prompt for each. The 8-second media request should only occur after an explicit selection. Test the primary edit without JavaScript. Keep the historical production record for the previous examples separate from active marketing links.

See the [delivery contract](../engineering/media-delivery.md#assistant-directed-film-examples).
