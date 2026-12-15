import { archiveStart, parseQuality, serializeQuality, type QualityBatch, type QualityRecord } from './quality-history';

// Each save has its own random key. Concurrent tabs never overwrite unrelated reviews.
const prefix='maxvideoai.admin.quality.v1.';
const ownKey=(key:string|null):key is string => key!==null && key.startsWith(prefix) && /^[a-f0-9-]{36}$/.test(key.slice(prefix.length));
type Store=Pick<Storage,'getItem'|'setItem'|'key'|'removeItem'|'length'>;

export function readReviews(storage:Store, now:number) {
  const batches: QualityRecord[]=[];
  const keys:string[]=[];
  for(let i=0;i<storage.length;i++) {
    const key=storage.key(i);
    if (ownKey(key)) keys.push(key);
  }
  for(const key of keys) {
    const batch=parseQuality(storage.getItem(key)??'');
    if(!batch) continue;
    if(batch.savedAt<archiveStart(now)) storage.removeItem(key);
    else if(batch.savedAt<=now) batches.push({...batch,key});
  }
  return batches.sort((a,b)=>b.savedAt-a.savedAt);
}

export function storeReview(storage:Store, batch:QualityBatch, existing:string|null, create=()=>crypto.randomUUID()) {
  const key=existing??prefix+create();
  if(!ownKey(key)) throw new Error('Invalid review key');
  const data=serializeQuality(batch);
  if(!parseQuality(data)) throw new Error('Invalid review');
  storage.setItem(key,data);
  return key;
}

export function removeReview(storage:Store, key:string) {
  if(ownKey(key)) storage.removeItem(key);
}

export function reviewChanged(event:StorageEvent) {
  return event.key===null||ownKey(event.key);
}
