'use client';
import {useEffect,useRef,useState} from 'react';
import {uploadVideoFile} from '@/lib/client-video-upload';
import {ownedAuthFetch} from '@/lib/owned-auth-fetch';
import type {ImageLibraryAsset} from '@/lib/studio/image-library';
import type {ImageConversationTurn,ImageTurnInput} from '@/lib/studio/image-conversation-contract';
import {imageTurnInputSchema} from '@/lib/studio/image-conversation-contract';
import {STUDIO_CONVERSATION_MAX_ATTACHMENTS} from '@/lib/studio/conversation-creation-contract';
import type {ConversationLocale} from '@/lib/studio/conversation-quote-presentation';
import {rememberShelfMedia,type ShelfMedia} from '../_lib/conversation-media-shelf';

export function useConversationMediaShelf(turns:ImageConversationTurn[],locale:ConversationLocale,mediaEnabled:boolean,accountKey:string,selection?:{scopeKey:string;ready:boolean}) {
  const [items,setItems]=useState<ShelfMedia[]>([]),[references,setReferences]=useState<ShelfMedia[]>([]);
  const [selectedId,setSelectedId]=useState<string|null>(null),[expanded,setExpanded]=useState(true);
  const [uploading,setUploading]=useState(false),[error,setError]=useState<string|null>(null);
  const all=useRef(items),attached=useRef(references),busy=useRef(false),alive=useRef(true);
  const pendingUpload=useRef<AbortController|null>(null);
  const initialized=useRef<string|null>(null);
  const storageKey=selection?'maxvideoai:studio:selection:v1:'+selection.scopeKey:null;
  const context=useRef({key:JSON.stringify([accountKey,selection?.scopeKey])});
  const contextKey=JSON.stringify([accountKey,selection?.scopeKey]);if(context.current.key!==contextKey)context.current={key:contextKey};
  const captured=context.current,liveMedia=useRef(mediaEnabled);liveMedia.current=mediaEnabled;
  const history=turns.flatMap(turn=>turn.referenceMentions??[]);
  const latestHistory=useRef(history);latestHistory.current=history;
  const t=(en:string,fr:string)=>locale==='fr'?fr:en;
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;pendingUpload.current?.abort();};},[]);
  useEffect(()=>{
    const desktop=window.matchMedia('(min-width: 801px)');
    const collapse=()=>{if(!desktop.matches)setExpanded(false);};
    collapse();desktop.addEventListener('change',collapse);
    return()=>desktop.removeEventListener('change',collapse);
  },[]);
  useEffect(()=>{
    let next=all.current;
    for(const mention of turns.flatMap(turn=>turn.referenceMentions??[]).slice(-24)) {
      if(next.some(item=>item.assetId===mention.assetId))continue;
      const kind=mention.label.startsWith('Video ')?'video':mention.label.startsWith('Audio ')?'audio':'image';
      next=rememberShelfMedia(next,{assetId:mention.assetId,kind,url:''},latestHistory.current).items;
    }
    if(next!==all.current){all.current=next;setItems(next);}
  },[turns]);
  useEffect(()=>{
    if(!storageKey||!selection?.ready||initialized.current===storageKey)return;
    initialized.current=storageKey;
    let input:Pick<ImageTurnInput,'references'|'attachments'|'referenceMentions'>|undefined;
    try {
      const saved=window.sessionStorage.getItem(storageKey);
      if(saved!==null){
        const parsed=imageTurnInputSchema.safeParse({...JSON.parse(saved),requestId:'00000000-0000-4000-8000-000000000001',message:'Restore selected media'});
        // Invalid local data never restores a different historical selection.
        input=parsed.success?parsed.data:{references:[]};
      }
    } catch {input={references:[]};}
    input??=turns.at(-1);
    if(input)restore(input);
    // Restore once, after the owned history loads. Polling must not undo a removal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[storageKey,selection?.ready,turns]);
  function saveSelection() {
    if(!storageKey)return;
    const refs=attached.current;
    try {window.sessionStorage.setItem(storageKey,JSON.stringify({
      references:refs.filter(ref=>!ref.kind||ref.kind==='image').map(ref=>ref.assetId),
      attachments:refs.flatMap(ref=>ref.kind==='video'||ref.kind==='audio'?[{type:'asset',assetId:ref.assetId,kind:ref.kind}]:[]),
      referenceMentions:refs.map(({assetId,label})=>({assetId,label})),
    }));} catch {/* A blocked store must not prevent using the current visible selection. */}
  }
  function attachMany(assets:ImageLibraryAsset[]):true|string {
    if(!alive.current||context.current!==captured)return 'This conversation is no longer active.';
    if(!assets.length||assets.some(asset=>!/^ma_[a-f0-9]{32}$/.test(asset.assetId)))return t('Choose media with a reusable library reference.','Choisissez un média avec une référence de bibliothèque réutilisable.');
    if(assets.some(asset=>!liveMedia.current&&asset.kind&&asset.kind!=='image')) {
      const message=t('Video and audio references are unavailable in this workspace. You can still preview them.','Les références vidéo et audio sont indisponibles dans cet espace. Vous pouvez toujours les consulter.');setError(message);return message;
    }
    const identities=new Set([...attached.current.map(item=>item.assetId),...assets.map(item=>item.assetId)]);
    if(identities.size>STUDIO_CONVERSATION_MAX_ATTACHMENTS) {
      const message=t(`You can attach up to ${STUDIO_CONVERSATION_MAX_ATTACHMENTS} media to one message.`,`Vous pouvez joindre ${STUDIO_CONVERSATION_MAX_ATTACHMENTS} médias par message.`);setError(message);return message;
    }
    let next=all.current;
    const refs=attached.current.slice();
    for(const asset of assets) {
      const remembered=rememberShelfMedia(next,asset,latestHistory.current);next=remembered.items;
      if(!refs.some(ref=>ref.assetId===asset.assetId))refs.push(remembered.item);
    }
    all.current=next;attached.current=refs;setItems(next);setReferences(refs);saveSelection();
    setSelectedId(assets.at(-1)?.assetId??null);setExpanded(window.matchMedia('(min-width: 801px)').matches);setError(null);return true;
  }
  function attach(asset:ImageLibraryAsset) {
    return attachMany([asset])===true?all.current.find(item=>item.assetId===asset.assetId)!:null;
  }
  async function attachWithRights(asset: ImageLibraryAsset) {
    try {
      const { ensureReferenceRights } = await import('@/components/legal/ensure-reference-rights.client');
      await ensureReferenceRights(accountKey);
      if (alive.current && context.current === captured) return attach(asset);
    } catch (failure) {
      if (alive.current && !(failure instanceof DOMException && failure.name === 'AbortError')) {
        setError(t('Could not verify the reference rules.', 'Impossible de vérifier les droits sur les références.'));
      }
    }
    return null;
  }
  function detach(assetId:string) {
    attached.current=attached.current.filter(item=>item.assetId!==assetId);setReferences(attached.current);
    saveSelection();
    setError(!mediaEnabled&&attached.current.some(item=>item.kind!=='image')?t('Remove the video or audio references to send a new message in this image-only workspace.','Retirez les références vidéo ou audio pour envoyer un nouveau message dans cet espace image.'):null);
  }
  function clear() {attached.current=[];setReferences([]);saveSelection();}
  function restore(input:Pick<ImageTurnInput,'references'|'attachments'|'referenceMentions'>) {
    const values=[...input.references.map(assetId=>({assetId,kind:'image' as const})),...(input.attachments??[]).flatMap(ref=>ref.type==='asset'?[{assetId:ref.assetId,kind:ref.kind}]:[])];
    const previous=all.current;
    const known=[...latestHistory.current,...previous];
    let next:ShelfMedia[]=values.flatMap(value=>{
      const label=input.referenceMentions?.find(item=>item.assetId===value.assetId)?.label;
      return label?[{url:'',...previous.find(item=>item.assetId===value.assetId),...value,label}]:[];
    });
    for(const value of values) {
      if(!next.some(item=>item.assetId===value.assetId))next=rememberShelfMedia(next,{url:'',...previous.find(item=>item.assetId===value.assetId),...value},known).items;
    }
    for(const item of previous)if(!next.some(value=>value.assetId===item.assetId))next=rememberShelfMedia(next,item,known).items;
    all.current=next;setItems(next);
    attached.current=values.map(value=>next.find(item=>item.assetId===value.assetId)!);setReferences(attached.current);
    saveSelection();
    setSelectedId(attached.current.at(-1)?.assetId??null);setExpanded(window.matchMedia('(min-width: 801px)').matches);
    setError(!mediaEnabled&&attached.current.some(item=>item.kind!=='image')?t('Remove the video or audio references to send a new message in this image-only workspace.','Retirez les références vidéo ou audio pour envoyer un nouveau message dans cet espace image.'):null);
  }
  async function upload(files:File[]) {
    if(busy.current)return;
    const kinds:Record<string,'image'|'video'|'audio'>={'image/png':'image','image/jpeg':'image','image/webp':'image','video/mp4':'video','video/quicktime':'video','audio/mpeg':'audio','audio/wav':'audio','audio/x-wav':'audio','audio/mp4':'audio','audio/x-m4a':'audio','audio/m4a':'audio'};
    if(files.length+attached.current.length>STUDIO_CONVERSATION_MAX_ATTACHMENTS) {setError(t(`Attach up to ${STUDIO_CONVERSATION_MAX_ATTACHMENTS} media at a time.`,`Joignez ${STUDIO_CONVERSATION_MAX_ATTACHMENTS} médias au maximum.`));return;}
    if(files.some(file=>!kinds[file.type]||(!mediaEnabled&&kinds[file.type]!=='image'))) {setError(t('Choose a supported image'+(mediaEnabled?', MP4/MOV video, or MP3/WAV/M4A audio.':': PNG, JPEG or WebP.'),'Choisissez une image compatible'+(mediaEnabled?', une vidéo MP4/MOV ou un audio MP3/WAV/M4A.':' : PNG, JPEG ou WebP.')));return;}
    busy.current=true;setUploading(true);setError(null);
    const controller=new AbortController();pendingUpload.current=controller;
    const request=(input:RequestInfo|URL,init?:RequestInit)=>ownedAuthFetch(input,accountKey,{...init,signal:controller.signal});
    try {
      for(const file of files) {
        const kind=kinds[file.type];
        if(kind==='video') {
          const asset=await uploadVideoFile(file,{request,
            abortRequest:(input,init)=>ownedAuthFetch(input,accountKey,{...init,signal:AbortSignal.timeout(10_000)}),
          });
          if(!asset.assetId)throw new Error('UPLOAD_FAILED');
          if(!alive.current)return;
          attach({...asset,assetId:asset.assetId,kind,name:file.name});
          continue;
        }
        const body=new FormData();body.set('file',file);
        const response=await request('/api/uploads/'+kind,{method:'POST',body});
        const data=await response.json();
        if(!response.ok||!data.ok||!/^ma_[a-f0-9]{32}$/.test(data.asset?.assetId??'')) throw new Error('UPLOAD_FAILED');
        if(!alive.current)return;
        attach({...data.asset,kind,name:file.name});
      }
    } catch {if(alive.current)setError(t('This import did not finish. Your attached media are still here. Try again from the library.','L’import n’a pas abouti. Vos médias joints sont conservés. Réessayez depuis la bibliothèque.'));}
    finally {busy.current=false;if(pendingUpload.current===controller)pendingUpload.current=null;if(alive.current)setUploading(false);}
  }
  return {items,references,selectedId,expanded,setSelectedId,setExpanded,attachWithRights,attachMany,detach,clear,restore,upload,uploading,error,setError};
}
