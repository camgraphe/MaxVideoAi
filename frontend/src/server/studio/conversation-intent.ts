import {exactFilmSeconds} from './conversation-film-duration';
import type {ImageDraft} from '@/lib/studio/image-conversation-contract';

/** A verbatim choice of the last server-rendered menu is selection intent only.
 * Prices remain historical; preparation and client confirmation still own execution. */
export function studioSelectedFilmPlan(message:string,history:readonly {reply?:string|null}[]):string|null {
  const previous=history.at(-1)?.reply??'';
  if(!/^(?:Cut plans for the complete|Découpages pour le film complet de|Opciones para la película completa de)\b/u.test(previous))return null;
  const normalized=(value:string)=>value.normalize('NFKC').trim().replace(/^-\s+/,'').replace(/[.!]\s*$/,'').replace(/\s+/g,' ').toLowerCase();
  const selection=normalized(message.replace(/^(?:please\s+)?(?:generate|prepare)(?:\s+this(?:\s+one)?)?\s*:\s*/i,''));
  return previous.split('\n').find(line=>/^\s*- \d+ × [\d.]+ s/u.test(line)&&normalized(line)===selection)?.replace(/^\s*- /,'')??null;
}

/** Only standalone salutations qualify; a greeting plus a brief must reach the director. */
export function studioGreetingReply(message:string,hasReferences:boolean):ImageDraft|null {
  if(hasReferences||message.length>80)return null;
  const text=message.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').trim().replace(/\s+/g,' ');
  const match=/^(hey|hi|hello|bonjour|bonsoir|salut|coucou|hola|buenos dias|buenas tardes|buenas noches)(?: studio)?$/.exec(text);
  if(!match)return null;
  const greeting=match[1];
  const reply=['bonjour','bonsoir','salut','coucou'].includes(greeting)
    ? 'Bonjour ! Que souhaitez-vous créer aujourd’hui ?'
    : ['hola','buenos dias','buenas tardes','buenas noches'].includes(greeting)
      ? '¡Hola! ¿Qué te gustaría crear hoy?'
      : 'Hey! What would you like to create today?';
  return {image:null,reply};
}

// A duration may belong to a future project, while the current turn asks
// for writing or advice. Never force a comparison for those instructions.
function discussBeforePricing(message: string): boolean {
  const text = message.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replaceAll('’',"'");
  const noEstimate = /\b(?:sans(?: (?:faire|preparer|demander) (?:de|un))?|pas de|aucun|no|without|sin)\s+(?:devis|prix|chiffrage|(?:price )?estimate|quote|pricing|presupuesto|precio)\b/;
  if (noEstimate.test(text) || /\b(?:ne chiffre (?:rien|pas)|do not quote|don't quote)\b/.test(text)) return true;
  if (/\b(?:quelles?|which|what|que)\s+(?:photos?|images?|references?|referencias?|fotos?|imagenes)\b/.test(text)) return true;
  const draft = /\b(?:storyboards?|prompts?|idees?|ideas?|decoupage|guion|planche|scenario|outline)\b/;
  if (!draft.test(text)) return false;
  return /\b(?:commence|commencer|d'abord|seulement|juste|uniquement|aide[- ]moi|ecris|ecrire|redige|propose|start with|first|only|just|draft|write|solo|solamente|primero|empieza|escribe)\b/.test(text);
}

/** A narrow routing hint, never a replacement for the director's reading of a creative brief. */
export function studioExplicitFilmDuration(message:string):number|null {
  if(discussBeforePricing(message))return null;
  if(/\b(?:export\w*|trim\w*|shorten\w*|edit\w*|synopsis|summar\w*|résum\w*|narrat\w*|script|retake|reprice|monter|assemble\w*|raccour\w*|ralent\w*|acc[eé]l[eé]r\w*|couper|recadr\w*|slow\w*|speed\w*|crop\w*|resize\w*)\b/i.test(message))return null;
  const filmObject=/^\s*(?:(?:a|an|un|une|una|des)\s+)?(?:(?:new|nouveau|nouvelle|nuevo|nueva)\s+)?(?:\d+(?:[.,]\d+)?\s*[- ]?\s*(?:seconds?|secondes?|segundos?|secs?|s|minutes?|mins?)\s+(?:(?!\b(?:for|of|pour|para|de|my|mon|mi)\b)[\p{L}\p{N}'’"-]+\s+){0,8})?(?:film|video|vidéo|vídeo|movie|montage|montaje|película)\b(?=\s*(?:$|[.!?,—-]|\d|(?:of|about|with|for|on|using|that|inspired|showing|de|d['’]|sur|avec|pour|con|sobre|para|cost)\b))/iu;
  const creation=/^\s*(?:(?:please|bonjour|hello|salut|hola)[\s,!]+)?(?:(?:peux|pourrais)[ -]tu\s+(?:me\s+)?|(?:can|could|would)\s+you\s+|(?:i|we)\s+(?:want|need|would like)\s+to\s+|(?:je|nous)\s+(?:veux|voudrais|souhaite|aimerais|voulons)\s+|quiero\s+)?(?:create|make|produce|plan|propose|créer|(?:crée|réalise|fais)(?:[ -]moi)?|réaliser|faire|crear|crea|haz|proponer|planificar)\s+(.+)$/i.exec(message);
  const budget=/\b(?:prix|price|cost|budget|co[uû]t(?:e(?:ra|rait)?|s)?|devis|precio|presupuesto|cuesta|costar[ií]a)\s+(?:(?:for|of|pour|de|para|to)\s+)?(?:(?:faire|cr[ée]er|r[ée]aliser|make|create|produce|hacer|crear)\s+)?(.+)$/i.exec(message);
  const shortBudget=/\b(?:combien\s+pour|how much(?: would| does| is)?(?: for)?)\s+(.+)$/i.exec(message);
  const wants=/^\s*(?:(?:(?:i|we)\s+|i['’]d\s+)?(?:want|need|(?:would\s+)?like)|(?:je\s+)?(?:veux|voudrais|souhaite|aimerais)|j['’]aimerais|(?:yo\s+)?(?:quiero|necesito))\s+(.+)$/i.exec(message);
  // The original bare "Create a 100-second — [subject]" brief implies a new film.
  const implicitFilm=/^\s*create\s+a\s+\d+[ -]second\s*[-—:]\s*\S/i.test(message);
  if(!implicitFilm&&![creation?.[1],budget?.[1],shortBudget?.[1],wants?.[1]].some(object=>object&&filmObject.test(object)))return null;
  return exactFilmSeconds(message);
}

/** Long creative copy uses its output budget for the requested text. Mixed production tasks keep their normal effort. */
export function studioLongPromptDraft(message: string): boolean {
  const text = message.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  if (!/\bprompts?\b/.test(text)) return false;
  const drafting = /\b(write|draft|rewrite|compose|redig\w*|ecri\w*|reecri\w*|redact\w*|escrib\w*|reescrib\w*)\b/.test(text);
  const long = /\b(long\w*|detail\w*|detaill\w*|detall\w*|larg\w*|words?|mots?|palabras?)\b/.test(text);
  const textOnly = /\b(text[- ]only|only text|texte seulement|texte uniquement|uniquement (?:du |le )?texte|solo texto|solamente texto)\b/.test(text);
  // A direct writing request also implies a text deliverable. Keep mixed requests on the planning profile.
  const direct = /^(?:(?:please|por favor|peux[- ]tu|puedes|could you|can you)\s+)?(?:write|draft|rewrite|compose|redig\w*|ecri\w*|reecri\w*|redact\w*|escrib\w*|reescrib\w*)\b[^.!?]{0,100}\bprompts?\b/.test(text.trim());
  const mixed = /\b(analy[sz]\w*|analiz\w*|compar\w*|render|rendu|devis|quote|prix|pricing|generat\w*|generer?|genera\w*|lance\w*)\b/.test(text);
  return drafting && long && (textOnly || (direct && !mixed));
}
