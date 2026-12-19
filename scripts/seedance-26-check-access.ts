import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_2_6_FLASH_DEFAULT_MODEL_ID,
} from '../frontend/src/server/video-providers/byteplus-modelark-constants';

const base = 'https://ark.ap-southeast.bytepluses.com/api/v3';
const ids = [BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID, BYTEPLUS_SEEDANCE_2_6_FLASH_DEFAULT_MODEL_ID];
const tasks = ['multimodal_to_video', 'video_editing', 'video_extension'];
const inputs = ['text', 'image', 'video', 'audio'];
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

/** GETs only. Never return response bodies, endpoint secrets, account data or job identifiers. */
export async function inspectSeedance26Access(env: NodeJS.ProcessEnv, request: typeof fetch = fetch, target = 'both') {
  if (target !== 'both' && target !== 'standard' && target !== 'flash') throw new Error('Unsupported variant.');
  const selected = target === 'both' ? ids : [ids[target === 'flash' ? 1 : 0]];
  const key = env.BYTEPLUS_ARK_API_KEY?.trim();
  if (!key || (env.BYTEPLUS_ARK_BASE_URL?.trim() || base).replace(/\/$/, '') !== base) {
    throw new Error('Review the regional ModelArk configuration.');
  }
  const get = async (url: URL) => {
    const response = await request(url, {
      method:'GET', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(20000),
      headers:{ Accept:'application/json', Authorization:'Bearer ' + key },
    });
    if (!response.ok) return { status:response.status, data:{} as Record<string,unknown> };
    return { status:response.status, data:record(await response.json()) };
  };
  const catalog = await get(new URL(base + '/models'));
  const versions = list(catalog.data.data).map(record);
  const checks = [];
  for (const id of selected) {
    const version = versions.find(model => model.id === id);
    const listed = version?.status === 'Published';
    const generationAPI = record(version?.api_supported)['contents/generations'] === true;
    const taskTypes = tasks.filter(task => list(version?.task_type).includes(task));
    const modalities = record(version?.modalities);
    const inputTypes = inputs.filter(type => list(modalities.input_modalities).includes(type));
    const outputVideo = list(modalities.output_modalities).includes('video');
    const configKey = id === ids[0] ? 'BYTEPLUS_ARK_SEEDANCE_2_6_MODEL_ID' : 'BYTEPLUS_ARK_SEEDANCE_2_6_FLASH_MODEL_ID';
    const matchesConfig = (env[configKey]?.trim() || id) === id;
    const url = new URL(base + '/contents/generations/tasks');
    url.searchParams.set('filter.model', id);
    url.searchParams.set('page_size', '1');
    const history = listed && generationAPI ? await get(url) : null;
    const historyReadable = history?.status === 200 && Array.isArray(history.data.items);
    const matchesContract = matchesConfig && listed && generationAPI && taskTypes.length === tasks.length
      && inputTypes.length === inputs.length && outputVideo && historyReadable;
    checks.push({ id, matchesConfig, listed, generationAPI, taskTypes, inputTypes, outputVideo,
      tasksHttp:history?.status ?? null, historyReadable, matchesContract });
  }
  return { checkedAt:new Date().toISOString(), catalogHttp:catalog.status, checks,
    submission:'untested', billing:'untested', quotas:'untested' } as const;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [target = 'both', ...extra] = process.argv.slice(2);
  if (!['standard', 'flash', 'both'].includes(target) || extra.length) {
    console.error('Usage: scripts/seedance-26-check-access.ts [standard|flash|both]');
    process.exit(2);
  }
  inspectSeedance26Access(process.env, fetch, target).then(report => {
    console.log(JSON.stringify(report, null, 2));
    if (report.catalogHttp !== 200 || report.checks.some(model => !model.matchesContract)) process.exitCode = 1;
  }).catch(() => {
    console.error('ModelArk read check failed. Verify the API key, regional URL and network without sharing credentials.');
    process.exitCode = 1;
  });
}
