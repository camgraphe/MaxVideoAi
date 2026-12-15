import assert from 'node:assert/strict';
import test from 'node:test';
import { projectReviewMedia, moderationLibraryOutputs } from '../frontend/server/admin-moderation-outputs';
import { moderationOutputs } from '../frontend/lib/admin/moderation-media';
import { BUILTIN_STARTER_MEDIA } from '../frontend/lib/starter-media';
import type { JobOutputRecord } from '../frontend/server/media-library-records';

const row={job_id:'one',user_id:'owner',video_url:'/examples/demo/1.mp4',
  audio_url:'/examples/demo/1.wav',thumb_url:'/examples/demo/1.webp',render_ids:null};
function output(kind:JobOutputRecord['kind'],position:number,patch:Partial<JobOutputRecord>={}):JobOutputRecord {
  const name=kind+position;
  return {id:name,jobId:row.job_id,userId:row.user_id,kind,position,status:'ready',
    url:'/examples/demo/'+name+'.'+(kind==='video'?'mp4':kind==='audio'?'wav':'webp'),
    storageUrl:null,thumbUrl:null,previewUrl:null,mimeType:null,width:null,height:null,durationSec:7,metadata:{},...patch};
}

test('real starter MP3s and WebPs remain available end to end while decorative assets stay hidden', async () => {
  for (const surface of ['audio','image'] as const) {
    for (const {src} of BUILTIN_STARTER_MEDIA[surface]) {
      const job = { ...row, video_url:null, audio_url:surface==='audio'?src:null, thumb_url:surface==='image'?src:null };
      const result = moderationOutputs(await projectReviewMedia(job,surface),surface);
      assert.equal(result.length,1);
      assert.equal(result[0].kind,surface);
      assert.equal(result[0].url,src);
      assert.ok(!result[0].thumbnailOnly);
    }
  }
  for (const url of ['/assets/frames/thumb-16x9.svg','/assets/gallery/sample.webp','/assets/app-starters/unexpected.mp4']) {
    const job = {...row,video_url:null,thumb_url:url,audio_url:null};
    assert.deepEqual(moderationOutputs(await projectReviewMedia(job,'image'),'image'),[]);
  }
});

test('standalone audio and generated AV mix are both playable in audio-first order',async()=>{
  const result=await projectReviewMedia(row,'audio');
  assert.deepEqual(result.media.map(item=>item.kind),['audio','video']);
  assert.equal(result.media[0]?.url,row.audio_url);
  assert.equal(result.media[1]?.url,row.video_url);
});

test('each approved file is ordered within its kind, with no duplicates, deleted or wrong-owner files',async()=>{
  const outputs=[
    output('video',2),output('audio',1),output('video',1),output('audio',0),output('video',1),output('image',0),
    output('image',1,{metadata:{role:'last_frame'}}),output('video',3,{status:'deleted'}),output('audio',2,{status:'pending'}),
    output('video',4,{jobId:'other'}),output('audio',3,{userId:'other'}),
  ];
  const result=await projectReviewMedia(row,'video',outputs);
  assert.deepEqual(result.media.map(item=>item.url?.split('/').pop()),['video1.mp4','video2.mp4','image0.webp','audio0.wav','audio1.wav']);
  const soundtrack=await projectReviewMedia(row,'audio',outputs);
  assert.equal(soundtrack.media[0].kind,'audio');
  assert.equal(soundtrack.media[0].durationSec,7);
  const retired=await projectReviewMedia(row,'video',[output('video',0,{status:'deleted'}),output('audio',0,{status:'deleted'})]);
  assert.equal(retired.videoUrl,undefined);
  assert.equal(retired.audioUrl,undefined);
  assert.equal(retired.thumbUrl,undefined);
  assert.deepEqual(retired.media,[]);
});

test('published editorial copy never resolves files from the original generation',async()=>{
  const editorial={...row,editorial_copy:true,audio_url:null};
  assert.equal((await moderationLibraryOutputs([editorial])).size,0);
  const published=await projectReviewMedia(editorial,'video',[output('video',2),output('audio',0)]);
  assert.deepEqual(published.media.map(item=>item.url),[row.video_url]);
  assert.equal(published.thumbUrl,row.thumb_url);
  assert.equal(published.audioUrl,undefined);
});

test('legacy aliases cannot revive a deleted or processing output', async () => {
  for (const status of ['deleted', 'pending', 'failed']) {
    const source = { ...row, audio_url: null, video_url: '/examples/demo/1.webp' };
    const image = await projectReviewMedia(source, 'image', [output('image', 0, { status })]);
    assert.deepEqual(image.media, []);
    assert.equal(image.videoUrl, undefined);
    const audio = await projectReviewMedia({ ...source, video_url: row.audio_url, thumb_url: null },
      'audio', [output('audio', 0, { status })]);
    assert.deepEqual(audio.media, []);
    const mix = await projectReviewMedia(row, 'video', [output('video', 0, { status }),output('audio', 0, { status })]);
    assert.deepEqual(mix.media, []);
  }
});
