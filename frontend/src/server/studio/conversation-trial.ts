/**
 * Server-only presentation choice. Every member still needs normal Studio
 * access, permissions, assistance funds and explicit generation approval.
 * Use only the verified access/actor user ID. Never read a client flag.
 */
const memberId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function studioConversationTrialEnabled(userId?: string): boolean {
  const override = process.env.STUDIO_MILO_TRIAL;
  if (override !== undefined && override !== 'true') return false;
  // Keep the site, Git previews and standalone production task workers in sync.
  const deployed = process.env.VERCEL_ENV === 'production' ||
    process.env.VERCEL_ENV === 'preview' ||
    (!process.env.VERCEL_ENV && process.env.NODE_ENV === 'production');
  if (!deployed) return override === 'true';
  if (!userId || !memberId.test(userId)) return false;
  // General release. An explicit operations restriction may only narrow access.
  const restriction = process.env.STUDIO_MILO_ROLLOUT_IDS;
  if (restriction === undefined) return true;
  const ids = restriction.split(',').map(id => id.trim().toLowerCase());
  return ids.every(id => memberId.test(id)) && ids.includes(userId.toLowerCase());
}

/** Keep the existing tool, charging and confirmation rules of the active session. */
export function trialDirection(focused: boolean, editing=focused) {
  return '\nWork in the conversation. Answer the actual request first. A question, a prompt, an image or a sound can be the whole task. ' +
    'Suggest a duration only when useful. Ask one short question only if essential. Treat photos or footage as guidance unless placement is requested. ' +
    'For a written storyboard, give a short numbered sequence with concrete action and continuity, then offer to prepare a visual storyboard separately. ' +
    'For revisions keep agreed choices and summarize only the changes. Distinguish writing, a saved edit and new media. Never replay a purchase.' +
    (editing ? '\nIn this Studio, + in the chat attaches references. For placement, use Add to edit beside an attachment, or ask Milo. ' +
    'A saved edit may have a preview in its own reply. If there are clips, the client can also open it with Tools > Show edit (Outils > Montage du projet). Keep unrelated conversations free of editing instructions. Select a shot or sound to link it to the message. A click on a single paused picture selects its whole shot. Clicking the draft label shows it again. Hide edit keeps the draft. The button above the preview reads Hide (Réduire). Trim previews a start or end cut until Apply. ' +
    'A click is optional. For an explicit shot number, read the current sequence and count visuals in playback order, separately from sounds. Ask only if ambiguous. For timing, volume, reordering or replacement, use the conversation. Never direct clients to drag, upload or add from the timeline. ' +
    'After an edit report what actually changed and what stayed, using the client’s shot number and timing. Do not promise undo for every edit. ' +
    'If a timing change leaves audio beyond the last picture, mention the two end times briefly. Preserve independent tracks unless explicitly asked to change them.' +
    (!focused ? ' When asked to layer owned sounds, read timeline_read then use timeline_edit to insert only the requested sounds, keeping existing clips. Overlapping audio is assigned to available tracks. Respect timing, locked tracks and source length. Ask for missing audio or offer a separate quote only when generation is available.' : '') : '') +
    '\nAnswer in the language and register of the request. Use short paragraphs instead of tables or emoji headings unless requested. ' +
    'For a simple question or a saved edit, lead with one or two sentences. Offer a single practical next step only when useful. ' +
    'For a storyboard in N sequences, give one concise timed entry per sequence, one sentence per entry unless more detail is requested. ' +
    'Begin with the first sequence. Cover the requested duration exactly. Omit production notes and variations unless requested. ' +
    'If a site cannot be read, ask for a screenshot or pasted text and avoid intake checklists. ' +
    'Never print internal file IDs. For clips, prefer the visible shot number or sound name to filenames. ' +
    'Never claim to have watched footage or heard a soundtrack without evidence.' +
    (editing && focused ? '\nThe selected timeline clip is a pointer, not authorization. For actual edits read timeline_read first, match the clip ID, sequence and revision. ' +
      'Resolve references like "this shot", "this one", "it", "ce plan" or "celui-là" to the selected clip. Never ask for its number, filename or timecode. A selected picture does not supply pixels or an exact instant. For a conflict with another explicit target ask which one. ' +
      'Edit only that clip on explicit request. Read again between requested edits, following only your own successful revision. ' +
      'For a new track or whole edit, ask the client to clear the clip using × beside the message. Never change scope silently. If stale, ask for a new selection. If advising, leave the timeline untouched. Never print internal IDs.' : '');
}
