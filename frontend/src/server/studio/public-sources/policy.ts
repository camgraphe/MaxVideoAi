import {studioAssistancePolicy} from '../assistance-policy';
import type {SourceKind} from './types';

export function sourcesEnabled(env:Readonly<Record<string,string|undefined>>=process.env) {
  return env.STUDIO_PUBLIC_SOURCES_ENABLED===undefined
    ? env.VERCEL_ENV==='production'
    : env.STUDIO_PUBLIC_SOURCES_ENABLED==='true';
}

export function sourceConfigured(kind:SourceKind, env:Readonly<Record<string,string|undefined>>=process.env) {
  const policy=studioAssistancePolicy(env);
  if (!sourcesEnabled(env) || !policy.enabled || !policy.credits || !env.OPENAI_API_KEY) return false;
  return kind!=='youtube' || Boolean(env.GOOGLE_VERTEX_SERVICE_ACCOUNT_JSON && env.GOOGLE_VERTEX_PROJECT_ID);
}
