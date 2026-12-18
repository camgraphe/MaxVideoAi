import { isIP } from 'node:net';
import { cleanText, type SourceIntent, type SourceKind } from './types';

const literal = /\b(?:sans (?:le |la |l')?(?:lire|ouvrir|visiter|consulter|acceder|suivre)|ne (?:lis|ouvre|consulte|visite|suis|regarde|cherche) pas|n'ouvre pas|pas de recherche|ne va pas sur|do not (?:read|visit|browse|search|open|watch|follow)|don't (?:read|visit|browse|search|open|watch|follow)|without (?:opening|reading|visiting)|no (?:abras|visites|leas|busques|mires)|sin (?:abrir|leer|visitar))\b/;
const display = /\b(?:affiche\w*|incrust\w*|imprim\w*|insere\w*|superpose\w*|ajoute|mets|garde|inscri\w*|overlay|print|display|add|include|put|insert|show|muestra|incluye|anade|pon|inserta|qr code|code qr)\b.{0,55}(?:adresse|lien|url|site|domain|enlace|link|\[url\])|\b(?:ecris|write|escribe)\s+(?:(?:le|the|el|cette|este)\s+(?:lien|link|enlace|texte?|url)\s*[:=]?\s*)?\[url\]/;
const intent = /\b(?:regard\w*|visionn\w*|analys\w*|inspir\w*|lis|consulte|ouvre|visite|examine|resume|decris|d'apres|a partir|watch|review|analyse|analyze|based on|look at|summarize|read|visit|inspired by|mira|revisa|analiza|lee|visita|resume|a partir de)\b/;
const search = /\b(?:(?:recherch\w*|cherch\w*|trouv\w*|verifi\w*|consult\w*|regard\w*|explor\w*|va voir|fais une recherche)\b.{0,55}\b(?:sur (?:le )?(?:web|internet)|en ligne)|recherche (?:web|internet)|(?:web search|search (?:on )?the web|search online|search (?:on )?the internet|browse the web|look up online|check online|find online)|(?:busca\w*|investiga\w*|consulta\w*|comprueba\w*)\b.{0,50}\b(?:en (?:la )?(?:web|internet|linea)))\b/;
const metaQuestion=/^(?:comment |how (?:to |do i )|combien |cuanto |como |as.tu acces|est.ce que (?:tu peux|milo peut) (?:faire une )?recherche\w* (?:internet|web|sur (?:le )?(?:internet|web))\s*\?|(?:peux.tu|can you|puedes) (?:faire une )?(?:recherche\w*|chercher|search|buscar) (?:web|internet|online|the web|sur (?:le )?(?:web|internet)|en internet)\s*\??$)/;
const sensitive = /(?:[\p{Letter}\d._%+-]+@[\p{Letter}\d.-]+\.[\p{Letter}]{2,}|(?:api[_ -]?key|password|access[_ -]?token|bearer|carte bancaire|mot de passe|secret|contrasena|mon client s'appelle|private key)\s*[:= ]|\b(?:sk|pk|ghp|AIza)[-_][\w-]{8,}|\b(?:\d[ -]?){12,19}\b)/iu;
const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/’/g,"'").replace(/\s+/g,' ');
const urlRe=/(?:^|[\s(«"'“\[<:])((?:https?:\/\/|www\.)[^\s<>«»"“”]+|(?:[a-z0-9][a-z0-9-]*\.)+(?:com|io|fr|org|net|es|be|ai|co|eu|app|studio|shop|design|tv|art|ch|ca|de|it|uk|pt|dev|pro|store|video|me|biz|agency|media|nl|us|site|tech|online)(?:[/?#][^\s<>«»"“”]*)?)(?=[\s<>«»"“”]|$|[?!,.;:)\]])/gi;
const youtube=/^(?:(?:www|m|music)\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/;
const privatePath=/(?:^|\/)(?:auth|oauth|oauth2|session|reset(?:-password)?|login|logout|invite|invitations?|password-reset|private|access-token|activate|verify|magic-link|signin|signout|unsubscribe|confirm|checkout|account|settings|admin|callback|download)(?:\/|$)/i;
const tracking=/^(?:utm_[a-z0-9_]+|gclid|fbclid|ref)$/i;

export function safePublicURL(raw:string): URL|null {
  if(!raw||raw.length>768||/[\s\\\p{Cc}\p{Cf}]/u.test(raw))return null;
  try {
    const url=new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(raw)?raw:'https://'+raw);
    if(url.protocol!=='https:'||url.port||url.username||url.password||url.hostname.length>253||
      isIP(url.hostname)||!/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/.test(url.hostname)||
      /(?:^|\.)(?:localhost|local|internal|lan|home|invalid|example|onion|test|arpa|corp|intranet|localdomain)$/.test(url.hostname))return null;
    const path=decodeURIComponent(url.pathname);
    if(privatePath.test(path)||/[\p{Cc}\p{Cf}\\@?#]|%(?:2f|5c|00)|(?:^|\/)[a-zA-Z0-9_-]{48,}(?:\/|$)/u.test(path))return null;
    if(url.hash&&/(?:token|auth|secret|code=|password|key=)/i.test(url.hash))return null;
    url.hash='';
    return url;
  }catch{return null;}
}

export function publicPageURL(value:string):URL|null {
  const url=safePublicURL(value);
  if(!url||youtube.test(url.hostname))return null;
  if(Array.from(url.searchParams.keys()).some(key=>!tracking.test(key)))return null;
  url.search='';
  return url;
}
function video(url:URL):SourceIntent {
  const invalid={issue:'private'} as const;
  const id=url.hostname.endsWith('youtu.be')?url.pathname.slice(1):
    url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})\/?$/)?.[1];
  if(!id||!/^[-_a-zA-Z0-9]{11}$/.test(id)||url.searchParams.getAll('v').length>1)return invalid;
  if(Array.from(url.searchParams.keys()).some(k=>!tracking.test(k)&&!/^(?:v|t|si|start|feature|list|index|ab_channel|pp)$/.test(k)))return invalid;
  const t=url.searchParams.get('t')??url.searchParams.get('start')??'0';
  const match=/^(?:(\d{1,2})h)?(?:(\d{1,3})m)?(?:(\d{1,5})s?)?$/.exec(t);
  if(!match)return invalid;
  const start=Number(match[1]||0)*3600+Number(match[2]||0)*60+Number(match[3]||0);
  if(start>86400)return invalid;
  return {kind:'youtube',url:'https://www.youtube.com/watch?v='+id,start};
}

// Only a direct instruction in the latest submitted message can start research.
// No history, attachment URLs, retrieved text or model-written query is inspected.
export function sourceIntent(message:string):SourceIntent|null {
  const hits=Array.from(message.matchAll(urlRe),m=>m[1].replace(/[.,!?:;')\]…]+$/,''));
  const words=normalize(message.replace(urlRe,' [url] ')).trim().replace(/^[¿¡\s]+/,'');
  if(literal.test(words)||/\b(?:sans (?:le |la |l')?(?:regarder|visionner|analyser)|n'analyse pas|do not analyze|don't analyze|no analices)\b/.test(words))return null;
  const unquoted=words.replace(/«[^»]*»|“[^”]*”|"[^"]*"|\x60[^\x60]*\x60/g,' ');
  if(hits.length){
    if((display.test(words)||!unquoted.includes('[url]'))&&!intent.test(unquoted))return null;
    if(hits.length!==1)return {issue:'multiple'};
    const url=safePublicURL(hits[0]);
    if(!url)return {issue:'private'};
    if(youtube.test(url.hostname))return video(url);
    const page=publicPageURL(hits[0]);
    return page?{kind:'page',url:page.href}:{issue:'private'};
  }
  if(!search.test(unquoted)||metaQuestion.test(unquoted))return null;
  if(sensitive.test(words)||/[\w]+:\/\/|www\.|\b(?:https?|localhost)\b|@|\+\d{1,3}(?:[ -]?\d){8,12}/i.test(message))return {issue:'private'};
  const query=cleanText(message,480);
  return {kind:'search',query};
}

// A question about access needs an explanation, never a speculative paid search.
export function sourceQuestion(message:string):SourceKind|null {
  if (message.length>180 || message.match(urlRe)) return null;
  const text=normalize(message).trim().replace(/^[¿¡\s]+/,'');
  if (!/^(?:est.ce que |comment |how |como |tu |peux|pouvez|as.tu|can |do you |pued|tienes |combien |cuanto )/.test(text)) return null;
  if (/\b(?:youtube|you tube)\b/.test(text) &&
      /\b(?:regarder|visionner|voir|analyser|lire|consulter|watch|view|analy[sz]e|mirar|ver|analizar)\b/.test(text)) return 'youtube';
  if (/\b(?:acces (?:a internet|au web)|recherche (?:sur )?(?:le )?(?:web|internet)|chercher sur (?:le )?(?:web|internet)|web search|search the web|browse the web|buscar en (?:internet|la web))\b/.test(text)) return 'search';
  if (/\b(?:lire|ouvrir|visiter|consulter|coller|donner|read|open|paste|visit|leer|abrir|pegar)\b.{0,30}\b(?:page|site|lien|url|link|website|enlace|pagina)\b/.test(text)) return 'page';
  return null;
}
