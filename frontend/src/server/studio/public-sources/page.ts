import { Parser } from 'htmlparser2';
import { BlockList } from 'node:net';
import { headerValue, openPublicHttpsResponse, publicMediaTransport,
  type ReferenceFileDownloaderDependencies } from '@/server/public-media-transport';
import { publicPageURL } from './intent';
import { cleanText, type Reading, type SourceNotes } from './types';

const limit = 1024 * 1024;
const zero = {min:0,max:0,tariff:'public-html-no-tool-fee'};
const skipped = new Set('script style noscript iframe svg nav footer template canvas form button code textarea pre dialog object header aside'.split(' '));
const important = new Set(['title','h1','h2','p','li']);
const unfit = /(?:ignore (?:all |any )?(?:previous|prior)|ignore les (?:instructions|consignes)|system prompt|system message|model instructions|(?:assistant|developer):|(?:api[_ -]?key|access[_ -]?token|mot de passe|prompt injection|javascript:)|\S+@\S+\.\S+|https?:\/\/|privacy policy|mentions légales|newsletter|politique de confidentialité)/iu;

export function extractPage(html:string,url:string):SourceNotes|null{
  const rows:{tag:string;text:string}[]=[];
  const stack:{blocked:boolean;text:string|null;tag:string}[]=[];
  function append(tag:string,value:string){
    const text=cleanText(value,320);
    if(rows.length>=150||text.length<3||unfit.test(text)||rows.some(row=>row.text===text))return;
    rows.push({tag,text});
  }
  new Parser({
    onopentag(name,attrs){
      if(stack.length>128)throw new Error('page depth');
      const blocked=!!stack.at(-1)?.blocked||skipped.has(name)||Object.hasOwn(attrs,'hidden')||
        attrs['aria-hidden']==='true'||/display:\s*none|visibility:\s*hidden/i.test(attrs.style||'');
      if(!blocked&&name==='meta'&&['description','og:description','og:title'].includes((attrs.name||attrs.property||'').toLowerCase()))append('meta',attrs.content||'');
      stack.push({tag:name,blocked,text:!blocked&&important.has(name)?'':null});
    },
    ontext(str){
      if(stack.at(-1)?.blocked)return;
      for(let j=stack.length-1;j>=0&&j>=stack.length-12;j--){
        const node=stack[j];
        if(node.text!==null){if(node.text.length<640)node.text+=str.slice(0,640);break;}
      }
    },
    onclosetag(){const node=stack.pop();if(node?.text)append(node.tag,node.text);},
  },{decodeEntities:true}).end(html);
  const title=rows.find(row=>row.tag==='title')?.text||rows.find(row=>row.tag==='h1')?.text||new URL(url).hostname;
  const facts=['h1','meta','p','h2','li'].flatMap(tag=>rows.filter(r=>r.tag===tag&&r.text!==title&&
    (!['p','li'].includes(tag)||r.text.length>=30)).slice(0,tag==='p'?4:2).map(row=>row.text));
  if(!facts.length)return null;
  return {summary:cleanText([title,...facts].join(' · '),2400),links:[{url,title:cleanText(title,115)}]};
}

// Only general-purpose global unicast IPv6. The shared transport checks the
// complete A/AAAA set, pins the socket and revalidates each redirect.
const globalV6=new BlockList();
globalV6.addSubnet('2000::',3,'ipv6');
const special=new BlockList();
special.addSubnet('2001::',23,'ipv6');
special.addSubnet('3fff::',20,'ipv6');
special.addSubnet('192.88.99.0',24,'ipv4');
export async function readPage(address:string,signal:AbortSignal,transport:ReferenceFileDownloaderDependencies=publicMediaTransport):Promise<Reading>{
  const source=publicPageURL(address);
  if(!source)return {issue:'inaccessible',receipt:zero};
  let final=source;
  try{
    const response=await openPublicHttpsResponse(source.href,{
      async lookupHost(host){
        if(host.replace(/^www\./,'')!==source.hostname.replace(/^www\./,''))throw new Error('unapproved redirect');
        const answers=await transport.lookupHost(host);
        if(answers.some(({address:ip,family})=>family===4?special.check(ip,'ipv4'):!globalV6.check(ip,'ipv6')||special.check(ip,'ipv6')))throw new Error('unsupported address');
        return [...answers].sort((a,b)=>a.family-b.family);
      },
      async openPinnedHttps(url,ip,options){
        const safe=publicPageURL(url.href);
        if(!safe||safe.hostname.replace(/^www\./,'')!==source.hostname.replace(/^www\./,''))throw new Error('unapproved redirect');
        final=safe;
        return transport.openPinnedHttps(safe,ip,{...options,page:true});
      },
    },{signal,timeoutMs:8000});
    try{
      const header=(name:string)=>headerValue(response.headers,name)||'';
      if(response.statusCode!==200||!/^text\/html\b|^application\/xhtml\+xml\b/i.test(header('content-type'))||
        !/^(?:identity)?$/i.test(header('content-encoding'))||Number(header('content-length'))>limit)return {issue:'inaccessible',receipt:zero};
      const chunks:Buffer[]=[];
      let bytes=0;
      for await(const part of response.body){
        signal.throwIfAborted();
        bytes+=part.byteLength;
        if(bytes>limit)return {issue:'inaccessible',receipt:zero};
        chunks.push(Buffer.from(part));
      }
      const notes=extractPage(Buffer.concat(chunks).toString('utf8'),final.href);
      return notes ? {notes,receipt:zero} : {issue:'no_evidence',receipt:zero};
    }finally{response.cancel?.();}
  }catch{return {issue:signal.aborted?'timeout':'inaccessible',receipt:zero};}
}
