import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSeedance26Access } from '../scripts/seedance-26-check-access';

const env: NodeJS.ProcessEnv = { NODE_ENV:'test', BYTEPLUS_ARK_API_KEY:'fake-secret' };
const ids = ['dreamina-seedance-2-6-261215', 'dreamina-seedance-2-6-flash-261215'];
const url = 'https://ark.ap-southeast.bytepluses.com/api/v3';
const models = ids.map(id => ({ id, status:'Published', api_supported:{'contents/generations':true},
  task_type:['multimodal_to_video','video_editing','video_extension'],
  modalities:{input_modalities:['text','image','video','audio'],output_modalities:['video']} }));

test('read-only account probe is origin pinned and discloses no task or account information', async () => {
  const calls:string[] = [];
  const mock:typeof fetch = async (input, init) => {
    const target = String(input);
    calls.push(target);
    assert.equal(init?.method,'GET');
    assert.equal(init?.redirect,'error');
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer fake-secret');
    return Response.json(target === url + '/models' ? {data:models} : {items:[{id:'private-id',content:'private-prompt'}]});
  };
  for (const BYTEPLUS_ARK_BASE_URL of ['https://example.test/api/v3',url + '/malicious',url + '?x']) {
    await assert.rejects(inspectSeedance26Access({...env,BYTEPLUS_ARK_BASE_URL},mock));
  }
  await assert.rejects(inspectSeedance26Access({} as NodeJS.ProcessEnv,mock));
  assert.deepEqual(calls,[]);
  await assert.rejects(inspectSeedance26Access(env, mock, 'unknown'));
  assert.deepEqual(calls, []);
  const report = await inspectSeedance26Access(env,mock);
  assert.deepEqual(calls,[url + '/models', ...ids.map(id => url + '/contents/generations/tasks?filter.model=' + id + '&page_size=1')]);
  assert.ok(report.checks.every(check => check.matchesContract));
  assert.equal(report.submission,'untested');
  assert.equal(report.billing,'untested');
  assert.doesNotMatch(JSON.stringify(report),/private|fake-secret/);
});

test('missing sibling, edited capabilities or denied task history do not pass the read check', async () => {
  for (const response of [{data:[models[0]]},{data:models.map(m => ({...m,task_type:['video_editing']}))},
    {data:models.map(m => ({...m,status:'unpublished'}))},{data:[]},{}]) {
    const result = await inspectSeedance26Access(env, async input => Response.json(String(input).endsWith('/models') ? response : {items:[]}));
    assert.equal(result.checks[1].matchesContract,false);
  }
  const denied = await inspectSeedance26Access(env, async input => String(input).endsWith('/models')
    ? Response.json({data:models}) : new Response('private-reason',{status:403}));
  assert.ok(denied.checks.every(check => check.listed && !check.matchesContract && check.tasksHttp === 403));
  const mismatch = await inspectSeedance26Access({...env,BYTEPLUS_ARK_SEEDANCE_2_6_MODEL_ID:ids[1]},
    async input => Response.json(String(input).endsWith('/models') ? {data:models} : {items:[]}));
  assert.equal(mismatch.checks[0].matchesContract,false);
  assert.equal(mismatch.checks[1].matchesContract,true);
});

test('each release can be checked without reading task history for the other model', async () => {
  for (const [index,target] of ['standard','flash'].entries()) {
    const calls: string[] = [];
    const report = await inspectSeedance26Access(env, async input => {
      const endpoint = new URL(String(input));
      if (endpoint.pathname.endsWith('/models')) return Response.json({data:[models[index]]});
      calls.push(endpoint.searchParams.get('filter.model')!);
      return Response.json({items:[]});
    }, target);
    assert.deepEqual(calls, [ids[index]]);
    assert.equal(report.checks.length, 1);
    assert.equal(report.checks[0].matchesContract, true);
    assert.equal(report.submission, 'untested');
  }
});
