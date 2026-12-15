'use client';

import { useCallback, useEffect, useState } from 'react';
import { readReviews, reviewChanged } from '@/lib/admin/quality-storage';
import type { QualityRecord } from '@/lib/admin/quality-history';

type State = {records:QualityRecord[]; now:number; error:boolean};
export function useQualityHistory() {
  const [history,setHistory]=useState<State>({records:[],now:0,error:false});
  const reload=useCallback(()=>{
    const now=Date.now();
    try { setHistory({records:readReviews(window.localStorage,now),now,error:false}); }
    catch { setHistory({records:[],now,error:true}); }
  },[]);
  useEffect(()=>{
    reload();
    const update=(event:StorageEvent)=>{if(reviewChanged(event)) reload();};
    window.addEventListener('storage',update);
    return ()=>window.removeEventListener('storage',update);
  },[reload]);
  return {...history,reload};
}
