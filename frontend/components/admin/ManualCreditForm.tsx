'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';

type Props={userId:string;accountLabel?:string|null;embedded?:boolean;className?:string};
type Confirmation={amountCents:number;note:string};
type Result={ok:boolean;message:string;receipt?:string};
const dollars=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol'}).format;

export function ManualCreditForm({userId,accountLabel,embedded=false,className}:Props) {
  const router=useRouter();
  const [amount,setAmount]=useState('');
  const [note,setNote]=useState('');
  const [confirmation,setConfirmation]=useState<Confirmation|null>(null);
  const [pending,setPending]=useState(false);
  const [status,setStatus]=useState<Result|null>(null);
  const sending=useRef(false);
  const field=useRef<HTMLInputElement>(null);

  function review(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending||confirmation) return;
    const raw=amount.trim().replace(',','.');
    const cents=Math.round(Number(raw)*100);
    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw)||!Number.isSafeInteger(cents)||cents<1) {
      setStatus({ok:false,message:'Saisissez un montant positif en USD avec deux décimales au maximum.'});
      field.current?.focus();
      return;
    }
    setStatus(null);
    setConfirmation({amountCents:cents,note:note.trim()});
  }

  async function submitCredit() {
    if (!confirmation||sending.current) return;
    sending.current=true;
    setPending(true);
    try {
      const response=await fetch(`/api/admin/users/${encodeURIComponent(userId)}/wallet`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({amountCents:confirmation.amountCents,note:confirmation.note||undefined}),
      });
      const payload=await response.json().catch(()=>null);
      if (!response.ok||!payload?.ok) throw new Error('Unconfirmed');
      setStatus({ok:true,message:dollars(confirmation.amountCents/100)+' ajoutés au portefeuille.',
        receipt:payload.receiptId?String(payload.receiptId):undefined});
      setAmount('');
      setNote('');
      router.refresh();
    } catch {
      setStatus({ok:false,message:'Crédit non confirmé. Vérifiez le journal des transactions avant de réessayer.'});
    } finally {
      setConfirmation(null);
      setPending(false);
      sending.current=false;
    }
  }

  return <form onSubmit={review} className={clsx('space-y-3 text-sm',!embedded&&'py-4',className)}>
    <fieldset className="grid gap-3" disabled={pending||!!confirmation}>
      <label className="grid gap-1">Montant en USD
        <input ref={field} inputMode="decimal" autoComplete="off" className="ad-input min-w-0" value={amount} placeholder="0,00"
          onChange={event=>{setAmount(event.target.value);setStatus(null);}} required/>
      </label>
      <label className="grid gap-1">Motif facultatif
        <input type="text" className="ad-input min-w-0" value={note} onChange={event=>setNote(event.target.value)}/>
      </label>
    </fieldset>
    {status && <p className={status.ok?'text-success':'text-error'} role={status.ok?'status':'alert'}>
      {status.message}{status.receipt && <> <a href={'/admin/transactions?receipt='+encodeURIComponent(status.receipt)}>Reçu #{status.receipt} ↗</a></>}
    </p>}
    {confirmation ? <div className="space-y-3">
      <p className="break-all" role="status">Ajouter <strong>{dollars(confirmation.amountCents/100)}</strong> au compte <strong>{accountLabel||userId}</strong>.
        {accountLabel && <small className="block text-text-muted">{userId}</small>}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="ad-button" disabled={pending} onClick={()=>setConfirmation(null)}>Annuler</button>
        <button type="button" className="ad-button" data-primary disabled={pending} onClick={submitCredit}>
          {pending?'Enregistrement…':'Confirmer le crédit'}
        </button>
      </div>
    </div> : <button type="submit" className="ad-button" disabled={pending}>Vérifier le crédit</button>}
  </form>;
}
