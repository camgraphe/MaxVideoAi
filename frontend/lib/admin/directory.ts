import type { AdminAuthAccount } from '@/server/admin-registrations';

const sizes=[25,50,100,200] as const;
const orderBy=['created','login','email','confirmed'] as const;
export type DirectoryOrder=typeof orderBy[number];
export const directorySizes=sizes;

export function readDirectoryOptions(params:Pick<URLSearchParams,'get'>) {
  const size=Number(params.get('perPage'));
  const sort=params.get('sort');
  return {
    perPage:sizes.find(n=>n===size)??100,
    sort:orderBy.find(key=>key===sort)??'created',
    ascending:params.get('order')==='asc',
  };
}

const collate = new Intl.Collator('fr',{numeric:true,sensitivity:'base'});
const date=(value:string|null|undefined)=>value && Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;

/** Sort every match before paginating. A missing date always sorts last. */
export function orderAccounts(accounts:AdminAuthAccount[],sort:DirectoryOrder,ascending:boolean) {
  if (sort==='created' && !ascending) return accounts; // Auth scan is already sorted by date then ID.
  const key=(a:AdminAuthAccount)=>sort==='email'?a.email||null:date(sort==='created'?a.created_at:sort==='login'?a.last_sign_in_at:a.confirmed_at);
  return accounts.map(account=>({account,value:key(account)})).sort((a,b)=>{
    const x=a.value,y=b.value;
    const fallback=()=>a.account.id.localeCompare(b.account.id);
    if (x==null || y==null) return Number(x==null)-Number(y==null)||fallback();
    const delta=typeof x==='number' && typeof y==='number'?x-y:collate.compare(String(x),String(y));
    return (ascending?delta:-delta)||fallback();
  }).map(item=>item.account);
}

/** The list only displays the provider. Full metadata belongs on the authorised account page. */
export function directoryMetadata(account:AdminAuthAccount) {
  const provider=account.app_metadata?.provider;
  return {appMetadata:typeof provider==='string'?{provider}:null,userMetadata:null};
}
