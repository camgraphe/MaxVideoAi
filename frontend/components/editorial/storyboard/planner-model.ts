import type { Language, Ratio, Values } from './prompt-model';
import starters from './prompt-templates.json';
import shots from './shot-plans.json';
import labels from './planner-copy.json';

export type Project = {
  locale: Language; subject: string; keep: string; topic: number;
  count: 1 | 2; ratio: Ratio; values: Values;
};

/** Milo starts a fresh ten-second clock on each board. HappyWan uses the whole film's clock. */
export function planShots({ locale, subject, keep, topic, count, ratio, values }: Project) {
  const c = labels[locale];
  const two = count === 2;
  const { angles, topic: actor, action, detail, reveal, finish } = values;
  const continuity = angles || actor || action
    ? 'In shots ' + (angles || '[shot numbers]') + ', keep ' + (actor || '[the character]') +
      ' recognizable by ' + (action || '[a distinct feature]') + '. Keep those features unique to this person.'
    : '';
  const goals = shots[topic][count - 1].slice();
  if (two && (detail || reveal || finish)) {
    const anchor = detail || '[matching detail]';
    goals[5] = 'End on ' + anchor + '.';
    goals[6] = 'Match ' + anchor + ' at the same size and position. ' + (reveal || '[camera move]') +
      ' to reveal ' + (finish || '[the result]') + '.';
  }
  const starter = starters[count - 1];
  const times = Array.from(starter.matchAll(/^([\d.]+ to [\d.]+ s)\. Image/gm), m => m[1]);
  const briefs = Array.from({ length: count }, (_, board) => {
    const lead = board === 0
      ? 'Plan ' + (two ? 'board 1 of 2' : 'a single storyboard') + ' for a ' + ratio + ' video. Give me six shots in 10 seconds.'
      : 'Plan board 2 of 2. Six more shots in 10 seconds, ' + ratio +
        '. Use the first board as your visual reference. Start the clock at zero for this board. Keep the same direction of movement.';
    const instruction = two && !board ? c.firstBoard[topic] : c.ideas[topic][3 + board];
    const fixed = [instruction, keep && 'Keep this consistent across every shot: ' + keep, continuity].filter(Boolean).join('\n');
    const start = board * 6;
    const outline = goals.slice(start, start + 6).map((text, i) =>
      times[start + i].replace(/[\d.]+/g, n => String(Number(n) - board * 10)) + '. ' + text
    ).join('\n');
    const review = 'Use the timings above as a starting point. Turn each line into a specific shot for this idea. Give each shot a time range, framing and one visible action. Return a written shot list only. Wait for my review before making any images.';
    return [lead, subject, fixed, outline, review].join('\n\n');
  });
  const w = ratio === '9:16' ? 3 : 2;
  const video = starter.replace(/\d+:\d+ video/, ratio + ' video')
    .replace(/\d columns and \d rows/, w + ' columns and ' + (6 / w) + ' rows')
    .replace(/panel (\d), row \d, column \d/g, (_, panel) =>
      'panel ' + panel + ', row ' + (1 + Math.floor((Number(panel) - 1) / w)) + ', column ' + (1 + (Number(panel) - 1) % w))
    .replace(/(Shot (\d+)\. )\[[^\]\n]+\]|\[subject, wardrobe and direction of travel\]/g, (_, label, n) =>
      n ? label + '[' + goals[Number(n) - 1] + ']' : keep || '[subject and identifying details]').split('\n');
  video.splice(1, 0, 'Subject: ' + subject);
  if (continuity) video.splice(keep ? 3 : 2, keep ? 0 : 1, continuity);
  const settings = (two ? c.configPair : c.config1).replace('{ratio}', ratio);
  return { briefs, settings, timed: video.join('\n') };
}

export function projectText(project: Project, href: string, plan: ReturnType<typeof planShots>, timed: string) {
  const { locale, count, topic, ratio } = project;
  const c = labels[locale];
  const lines = [
    'MaxVideoAI · ' + c.ideas[topic][0] + ' · ' + ratio + ' · ' + count * 6 + ' shots',
    new URL(href, 'https://maxvideoai.com').href, plan.settings, c.oneLine, c.introStep, '', 'MILO / 1', plan.briefs[0],
  ];
  if (count === 2) lines.push('', c.twoLine, '', 'MILO / 2', plan.briefs[1]);
  lines.push('', 'HAPPYWAN / ' + count * 10 + ' s', c.templateHint, timed, '', c.howToCut[topic]);
  if (count === 2) lines.push(c.howToJoin[topic]);
  return lines.join('\n');
}
