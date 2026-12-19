import { CAMGRAPH_ADMIN_USER_ID } from '@/lib/admin/exclusions';

// The local opt-in must agree with the named account. Adding other users to
// reporting exclusions or mistyping the owner must never move a shoot.
export function configuredCamgraphOwner(env: NodeJS.ProcessEnv = process.env) {
  if (env.VERCEL || env.VERCEL_ENV) return null;
  return env.SEEDANCE_26_CAMGRAPH_USER_ID?.trim() === CAMGRAPH_ADMIN_USER_ID ? CAMGRAPH_ADMIN_USER_ID : null;
}
