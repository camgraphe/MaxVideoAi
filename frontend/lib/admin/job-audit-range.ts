import { adminCalendarDayStart } from './reporting-window';

const ymd=/^\d{4}-\d\d-\d\d$/;

/** Calendar inputs cover complete Madrid days. Existing absolute time links retain their precision. */
export function jobDateBoundary(value:string|null, end=false) {
  if (!value) return null;
  const parsed=new Date(value);
  if (!Number.isFinite(parsed.getTime())) return null;
  if (!ymd.test(value)) return parsed;
  if (parsed.toISOString().slice(0,10)!==value) return null;
  return adminCalendarDayStart(parsed,end?1:0);
}
export function jobAuditWindow(from:string|null,to:string|null) {
  const fromDate=jobDateBoundary(from);
  const toDate=jobDateBoundary(to,true);
  const toExclusive=!!to&&ymd.test(to);
  const invalid=!!((from&&!fromDate)||(to&&!toDate)||
    (fromDate&&toDate&&(toExclusive?fromDate>=toDate:fromDate>toDate)));
  return {fromDate,toDate,toExclusive,invalid};
}
