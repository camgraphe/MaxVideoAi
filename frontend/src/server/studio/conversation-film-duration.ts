// Called only for a new-film request or an estimate. A number returned here
// overrides the model's total, so ambiguous instructions must fall through.
const counts = new Map([
  'zero un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize',
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen',
  'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis',
].flatMap(words => words.split(' ').map((word,i) => [word,String(i)] as const)));
for (const [value, words] of [
  [1,'une una'],[17,'dix-sept'],[18,'dix-huit'],[19,'dix-neuf'],[20,'vingt twenty veinte'],
  [30,'trente thirty treinta'],[40,'quarante forty cuarenta'],[50,'cinquante fifty cincuenta'],
] as const) for (const word of words.split(' ')) counts.set(word,String(value));

const numberPair = /\b\d+(?:[.,]\d+)?\s*(?:[-–—/]|a|to|ou|or|o|et|and|y)\s*\d+(?:[.,]\d+)?\s*(?:min|m\b|mn|s)/;
// Spoken alternatives may lack a conjunction ("deux trois minutes").
// Keep qualifying words after a duration from becoming a fixed target too.
const looseChoice = /\b\d+(?:,\s+|\s+)\d+\s*(?:min|mn|m\b|s)|\b(?:minutes?|mins?|mn|secondes?|seconds?|secs?|s)\s+(?:ou|or|o)\s+\d|\b(?:environ|approximativement|approximately|roughly)\b/;
const approximate = /\b(?:entre|between|from|jusqu'a|environ|maximum|minimum|moins de|plus de|about|up to|around|at least|hasta|aprox(?:imadamente)?|como maximo)\s+\d|\b(?:max(?:imum)?|minim(?:um|o)|maximo)\b/;
const componentBefore = /\b(?:plans?|prises?|sequences?|clips?|shots?|escenas?|tomas?)\s*(?:(?:de|of)\s+)?$/;
const componentAfter = /^\s+(?:(?:per|par|por)\s+)?(?:plans?|prises?|clips?|shots?|escenas?|tomas?)\b/;
const time = /\b(?:(\d{1,3}):(\d{2})|(\d+(?:[.,]\d+)?)\s*-?\s*(minutes?|minutos?|mins?|mn|m|secondes?|seconds?|segundos?|secs?|s)(?=\b|\d))/g;
const tail = /^\s*(?:(?:et|and|y)\s+)?(\d+)(?:\s*(?:secondes?|seconds?|segundos?|secs?|s)\b|(?=\s*(?:$|[.!?,;)]|(?:en|de|avec|pour|sur|dans|sans|qui|au|et|with|for|in|para|con|on|please|stp|s'il te plait)\b)))/;

export function exactFilmSeconds(message: string): number | null {
  const text = message.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('’',"'")
    .replace(/\b(minutes?|mins?|mn|minutos?)\s*(?:1\/2\b|½)/g,'$1 30 s')
    .replace(/\b(\w+)\s+(?:and a half|1\/2|½)\s+(minutes?|mins?)\b/g,'$1 $2 30 s')
    .replace(/\b(minutes?|mins?|minutos?)\s+(?:et demie?|and a half|y medi[ao])\b/g,'$1 30 s')
    .replace(/\b(?:vingt|trente|quarante|cinquante)[ -](?:et[ -])?(?:un|deux|trois|quatre|cinq|six|sept|huit|neuf)\b/g,
      phrase => {const words=phrase.split(/[ -]/);return String(Number(counts.get(words[0]))+Number(counts.get(words.at(-1)!)));})
    .replace(/\bdix[- ](?:sept|huit|neuf)\b|\b[a-z]+\b/g, word => counts.get(word.replace(' ','-')) ?? word)
    .replace(/\b(?:9:16|16:9|21:9|4:3|3:4|1:1)\b/g,' ');
  if (/\b(?:minutes?|mins?|mn|minutos?)\s*\d+\s*\//.test(text)) return null;
  if (numberPair.test(text) || looseChoice.test(text) || approximate.test(text) || /\b\d+\s*(?:heures?|hours?|horas?|h)\b/.test(text)) return null;

  let total: number | null = null;
  let consumed = 0;
  for (const match of text.matchAll(time)) {
    const start = match.index;
    if (start < consumed) continue;
    const [,clock,clockPart,amount,unit] = match;
    const end = start + match[0].length;
    const before = text.slice(0,start);
    const after = text.slice(end);
    if (componentBefore.test(before) || componentAfter.test(after)) continue;
    if (total !== null || /\b(?:a partir de|at|vers|depuis|until|jusqu'a|before|apres|avant|au repere)\s*$/.test(before)) return null;

    let seconds: number;
    if (clock) {
      if (/\ba\s*$/.test(before) || +clockPart >= 60 || after.startsWith(':')) return null;
      seconds = Number(clock)*60 + Number(clockPart);
    } else {
      const value = Number(amount.replace(',','.'));
      const minutes = unit.startsWith('m');
      const extra = minutes && tail.exec(after);
      if (extra) {
        if (!Number.isInteger(value) || +extra[1] >= 60) return null;
        consumed = end + extra[0].length;
      }
      seconds = minutes ? value*60 + (extra ? Number(extra[1]) : 0) : value;
    }
    if (!Number.isInteger(seconds) || seconds<=30 || seconds>1200) return null;
    total = seconds;
  }
  return total;
}
