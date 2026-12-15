import assert from 'node:assert/strict';
import test from 'node:test';
import { day, parseQuality, qualityBatch, reviewHistoryCsv, reviewTrend, serializeQuality } from '../frontend/lib/admin/quality-history';
import { readReviews, removeReview, storeReview } from '../frontend/lib/admin/quality-storage';
import type { QualitySample } from '../frontend/lib/admin/quality-review';

const now=Date.parse('2026-03-30T06:00:00Z');
const sample:QualitySample={model:'Audio 2.0',surface:'audio',mark:'issue',reason:'voice'};
const data=(at=now,model=sample.model)=>qualityBatch(new Map([
  ['job-A',{...sample,model}],['job-B',{...sample,model,mark:'good'}],
]),at);
function store() {
  const values=new Map<string,string>();
  return {
    get length(){return values.size;},
    getItem:(key:string)=>values.get(key)??null,
    setItem:(key:string,value:string)=>{values.set(key,value);},
    removeItem:(key:string)=>{values.delete(key);},
    key:(i:number)=>Array.from(values.keys())[i]??null,
  };
}

test('retained quality summaries contain counts only and discard untrusted extra fields',()=>{
  const text=serializeQuality(data());
  const parsed=JSON.parse(text);
  assert.deepEqual(Object.keys(parsed),['savedAt','rows']);
  assert.deepEqual(parsed.rows,[{surface:'audio',model:'Audio 2.0',good:1,issue:1,reasons:{voice:1}}]);
  assert.doesNotMatch(text,/job-A|job-B/);
  const added={...parsed,prompt:'user text',rows:[{...parsed.rows[0],jobId:'secret',url:'https://demo.invalid'}]};
  assert.equal(serializeQuality(parseQuality(JSON.stringify(added))!),text);
  for(const name of ['test@example.org','https://source.example/a','abc?sig=private','76a15e03-a4c1-422a-a6af-1bf939213aa9']) {
    assert.equal(data(now,name).rows[0].model,'Inconnu');
  }
});

test('bad, future or tampered counts cannot appear in the trend',()=>{
  const base=JSON.parse(serializeQuality(data()));
  assert.equal(parseQuality('not json'),null);
  for(const patch of [{good:-1},{surface:'other'},{issue:0},{good:1.5},{good:'4'},{model:{}},
    {reasons:{alien:1}},{reasons:null},{reasons:{noise:2}},{reasons:{constructor:1}}]) {
    assert.equal(parseQuality(JSON.stringify({...base,rows:[{...base.rows[0],...patch}]})),null);
  }
  assert.equal(reviewTrend([data(now+100)],7,now,{surface:'',model:''}).total,0);
});

test('two reviews in separate tabs coexist, re-saving replaces one, retention uses UTC days and never clears unrelated data',()=>{
  const storage=store();
  const key=storeReview(storage,data(),null);
  const older=storeReview(storage,data(now-89*day),null);
  const expired=storeReview(storage,data(now-90*day),null);
  storage.setItem('elsewhere','stable');
  storeReview(storage,data(now,'Updated'),key);
  assert.equal(readReviews(storage,now).length,2);
  assert.equal(readReviews(storage,now)[0].rows[0].model,'Updated');
  assert.equal(storage.getItem(expired),null);
  assert.ok(storage.getItem(older));
  assert.throws(()=>storeReview(storage,data(),'elsewhere'));
  removeReview(storage,key);
  removeReview(storage,'elsewhere');
  assert.equal(storage.getItem('elsewhere'),'stable');
  assert.equal(readReviews(storage,now).length,1);
});

test('trend compares weighted rates on completed samples per surface with dates and prior sample counts',()=>{
  const earlier=qualityBatch(new Map([['job-old',{...sample,mark:'good'}]]),now-7*day);
  const image=qualityBatch(new Map([['job-I',{...sample,surface:'image',reason:'artifacts'}]]),now);
  const a=[data(),data(now-6*day),earlier,image,data(now-15*day),data(now,'Other')];
  const trend=reviewTrend(a,7,now,{model:'Audio 2.0',surface:'audio'});
  assert.equal(trend.rows.length,1);
  assert.equal(trend.total,4);
  assert.equal(trend.issues,2);
  assert.equal(trend.rows[0].previous,1);
  assert.equal(trend.rows[0].delta,-50);
  assert.equal(trend.rows[0].reasons.get('voice'),2);
  assert.equal(trend.points.length,7);
  assert.deepEqual(trend.points.map(p=>p.total),[2,0,0,0,0,0,2]);
  assert.equal(reviewTrend(a,90,now,{model:'',surface:''}).rows.every(row=>row.delta===null),true);
  assert.equal(reviewTrend(a,30,now,{model:'',surface:'image'}).rows[0].delta,null);
  const csv=reviewHistoryCsv(trend.details);
  assert.doesNotMatch(csv,/Other|"image"|job-/);
  assert.equal(csv.split('\r\n').length,3);
  assert.match(csv,/2026-03-24T06:00:00.000Z/);
});
