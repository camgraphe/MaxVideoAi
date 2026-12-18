import {query} from '@/lib/db';
import {sourceConfigured} from './public-sources/policy';

// Only advertise shortcuts the current server and operator actually enabled.
// Actual source dispatch retains its own independent model and credit checks.
export async function trialSourceAvailability(enabled:boolean) {
  if(!enabled || !sourceConfigured('search'))return {web:false,pageIdeas:false};
  const rows=await query<{kind:string}>("SELECT kind FROM studio_source_settings WHERE kind IN ('search','page') AND enabled").catch(()=>[]);
  return {web:rows.some(row=>row.kind==='search'),pageIdeas:rows.some(row=>row.kind==='page')};
}
