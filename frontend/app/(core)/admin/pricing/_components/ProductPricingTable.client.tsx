'use client';
import { PricingWarnings } from '@/components/admin-system/pricing/PricingWarnings';

import { useEffect, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import useSWR from 'swr';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import type { ProductPricingCategory, ProductPricingInventory, ProductPricingRow } from '@/lib/admin/product-pricing-contract';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import { AdminPricingChangePreviewDialog } from '@/components/admin-system/pricing/AdminPricingChangePreviewDialog';
import { AdminPricingHistory } from '@/components/admin-system/pricing/AdminPricingHistory';
import { AdminActionButton } from '@/components/admin-system/shell/AdminActionLink';
import { AdminDynamicToolPriceField } from '@/components/admin-system/pricing/AdminDynamicToolPriceField.client';
import { useAdminBillingProductsController } from '../../billing-products/_hooks/useAdminBillingProductsController';
import { pricingPolicySelectorKey } from '../_lib/pricing-cockpit-view-model';
import type { AudioPolicyAction } from '../_lib/audio-policy';
import { RECAST_PRICING_SELECTOR } from '@/lib/character-recast-pricing';

type Selector = { engineId: string; mode?: string; resolution?: string };
type Props = { category: ProductPricingCategory; onInspectPolicy: (selector: Selector) => void; onLock: (locked: boolean) => void;
  audioAction?: AudioPolicyAction | null; onPreviewAudio?: () => void;
  policyEditor?: ReactNode; policyEditorKey?: string | null; policyLocked?: boolean };
async function fetchInventory(url: string): Promise<{ inventory: ProductPricingInventory }> {
  const response = await fetch(url, { cache: 'no-store' });
  const body = await response.json();
  if (!response.ok || !body.ok) throw new Error('Prix indisponibles.');
  return body;
}
function money(cents: number | null, currency: string, digits = 2) {
  return cents == null || !Number.isFinite(cents) ? '—' : new Intl.NumberFormat('en-US', {
    style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: digits,
  }).format(cents / 100);
}

function localProduct(row:ProductPricingRow) {
  const units:Record<string,string>={song:'chanson','1k chars':'1 000 car.',board:'planche',run:'exéc.', 's output':'s de sortie'};
  const unit=Object.hasOwn(units,row.unit)?units[row.unit]:row.unit;
  return { ...row, unit, scenario: row.scenario.replace('1 run', '1 exécution') };
}

function matchesQuery(value:string, query:string) {
  const clean=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const text=clean(value);
  return clean(query).trim().split(/\s+/).every(word=>text.includes(word));
}

function productMetrics(row:ProductPricingRow) {
  const customerUnit = row.totalCents == null || row.quantity <= 0 ? null : row.totalCents / row.quantity;
  const supplierUnit = row.supplierCents == null || row.quantity <= 0 ? null : row.supplierCents / row.quantity;
  const difference = row.totalCents == null || row.supplierCents == null ? null : row.totalCents - row.supplierCents;
  const margin = difference == null || !row.totalCents ? null : difference / row.totalCents * 100;
  return {customerUnit,supplierUnit,difference,margin};
}
function marginLabel(margin:number|null) {
  return margin==null?'—':margin.toLocaleString('fr-FR',{maximumFractionDigits:1})+' %';
}
function ProductDetail({row}:{row:ProductPricingRow}) {
  const {margin,difference,customerUnit,supplierUnit}=productMetrics(row);
  return <>
    <dl className="pc-numbers">
      <div><dt>Coût estimé · {{catalogue:'catalogue',budget:'budget',unknown:'source inconnue'}[row.supplierBasis]}</dt><dd><strong>{money(row.supplierCents,row.currency,4)}</strong></dd></div>
      <div><dt>Prix client</dt><dd><strong>{money(row.totalCents,row.currency)}</strong></dd></div>
      <div><dt>Écart estimé</dt><dd><strong>{money(difference,row.currency,4)}</strong></dd></div>
      <div><dt>Marge brute avant frais</dt><dd><strong>{marginLabel(margin)}</strong></dd></div>
      {row.category === 'audio' && <>
        <div><dt>Coût par {row.unit}</dt><dd><strong>{money(supplierUnit,row.currency,4)}</strong></dd></div>
        <div><dt>Prix par {row.unit}</dt><dd><strong>{money(customerUnit,row.currency,4)}</strong></dd></div>
      </>}
    </dl>
    <ul className="space-y-1 text-xs text-text-secondary">{row.notes.map(note=><li key={note}>{note}</li>)}</ul>
  </>;
}

export function ProductPricingTable({ category, onInspectPolicy, onLock, policyEditor, policyEditorKey, policyLocked = false, audioAction, onPreviewAudio }: Props) {
  const [duration, setDuration] = useState(10);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [policyEditorRow, setPolicyEditorRow] = useState<string | null>(null);
  const inventory = useSWR(`/api/admin/pricing/products?durationSec=${duration}`, fetchInventory);
  const billing = useAdminBillingProductsController();
  const locked = billing.refreshLocked || policyLocked;
  useEffect(() => { onLock(billing.refreshLocked); return () => onLock(false); }, [billing.refreshLocked, onLock]);

  const currentInventory = !inventory.error ? inventory.data?.inventory : undefined;
  const rows = currentInventory?.rows.map(localProduct).filter((row) => row.category === category &&
    matchesQuery(`${row.label} ${row.scenario} ${row.id}`, query)) ?? [];
  const row = rows.find(candidate=>candidate.id===selectedId);
  const closeDetail = () => {
    if (locked) return;
    setSelectedId(null);
    setEditorOpen(false);
    setPolicyEditorRow(null);
  };
  const notices = <>
    {billing.error && <AdminNotice tone="warning">{billing.error.message}</AdminNotice>}
    {billing.notice && <AdminNotice>{billing.notice}</AdminNotice>}
    {billing.postCommitWarning && <AdminNotice tone="warning">{billing.postCommitWarning.message}</AdminNotice>}
  </>;
  const productEditor = editorOpen && billing.draft && billing.selectedProduct ? <div className="pc-product-editor space-y-3">
    <strong>{billing.selectedProduct.label} · {billing.draft.dynamicPriceMultiplier === undefined ? 'tarif actuel' : 'minimum actuel'} {money(billing.selectedProduct.unitPriceCents, billing.selectedProduct.currency)}/{billing.selectedProduct.unitKind}</strong>
    <div className="flex flex-wrap items-end gap-3">
      <label className="space-y-1 text-xs"><span className="block">{billing.draft.dynamicPriceMultiplier === undefined ? 'Prix unitaire' : 'Minimum'} en centimes (100 = 1 {billing.draft.currency})</span>
        <input aria-label="Prix du produit en centimes" type="number" min={0} step={1} value={billing.draft.unitPriceCents}
          disabled={billing.interactionLocked || policyLocked} onChange={(event) => billing.updateDraft('unitPriceCents', event.target.value)} className="ad-input w-36"/>
      </label>
      <AdminDynamicToolPriceField value={billing.draft.dynamicPriceMultiplier} disabled={billing.interactionLocked || policyLocked}
        onChange={value => billing.updateDraft('dynamicPriceMultiplier', value)} />
      <AdminActionButton type="button" variant="primary" disabled={billing.interactionLocked || policyLocked} onClick={billing.previewDraft}>Prévisualiser le tarif</AdminActionButton>
    </div>
    <p className="ar-note">{billing.draft.dynamicPriceMultiplier === undefined ? 'Le prix sera appliqué après confirmation.'
      : 'Le client paie le plus élevé des deux montants, le minimum ou le coût estimé multiplié par le coefficient. L’aperçu compare plusieurs durées et résolutions.'}</p>
  </div> : null;
  return <div className="pc-catalogue">
    <div className="ad-filter">
      <label className="ad-search pc-product-search"><Search size={15}/>
        <input className="ad-input" type="search" aria-label="Rechercher un produit" placeholder="Produit, référence, scénario…" value={query} disabled={locked}
          onChange={event => setQuery(event.target.value)} />
      </label>
      {category !== 'storyboard' && <label className="flex items-center gap-2 text-xs text-text-secondary">Durée de référence
        <select className="ad-input" aria-label="Durée du produit" value={duration} disabled={locked}
          onChange={event => setDuration(Number(event.target.value))}>
          {[3, 5, 10, 30, 60, 120, 184].map((value) => <option key={value} value={value}>{value} s</option>)}
        </select>
      </label>}
      {category === 'audio' && currentInventory && audioAction?.kind === 'preview' && onPreviewAudio &&
        <AdminActionButton type="button" disabled={locked || Boolean(row)} onClick={onPreviewAudio}>
          Prévisualiser Audio ×3
        </AdminActionButton>}
      {category === 'audio' && currentInventory && audioAction?.kind === 'current' &&
        <span className="text-xs text-text-secondary">Coût fournisseur ×3 · Arrondi aux 0,05 $ supérieurs</span>}
    </div>
    {category === 'audio' && audioAction?.kind === 'exception' &&
      <AdminNotice tone="warning">La règle {audioAction.ruleId} est prioritaire. Vérifiez ce tarif avant de généraliser le ×3.</AdminNotice>}
    {inventory.isLoading && <p role="status" className="ar-empty">Chargement des prix…</p>}
    {inventory.error && <AdminNotice tone="warning">Prix indisponibles. Actualisez la page pour réessayer.</AdminNotice>}
    {currentInventory && !rows.length && <p role="status" className="ar-empty">Aucun produit trouvé.</p>}
    <PricingWarnings warnings={currentInventory?.warnings??[]}/>
    {rows.length>0 && <>
      <p className="pc-explain"><span>{rows.length} scénario{rows.length===1?'':'s'} · Marge brute estimée avant frais.{category !== 'audio' && ' Les valeurs unitaires servent à comparer les offres.'}</span><span>USD</span></p>
      <div className="ad-grid pc-price-grid" data-category={category}><table aria-label="Coûts et prix des produits">
        <thead><tr><th>Produit</th><th>Scénario</th><th className="ad-num">Coût unitaire</th><th className="ad-num">Prix unitaire</th>
          <th className="ad-num">Coût total</th><th className="ad-num">Prix client</th><th className="ad-num">Marge</th></tr></thead>
        <tbody>{rows.map(item=>{
          const {customerUnit,supplierUnit,margin}=productMetrics(item);
          return <tr key={item.id} data-selectable={!locked||undefined} data-selected={item.id===selectedId||undefined}
            onClick={()=>{if(!locked) setSelectedId(item.id);}}>
            <td>
              <button type="button" disabled={locked} className="pc-open ad-clip" title={item.label}>{item.label}</button>
              {item.category === 'audio' && <span className="pc-mobile-scenario">{item.scenario}</span>}
            </td>
            <td><span className="ad-clip pc-scenario" title={item.scenario}>{item.scenario}</span></td>
            <td className="ad-num">{money(supplierUnit,item.currency,4)}{supplierUnit!=null && '/'+item.unit}</td>
            <td className="ad-num">{money(customerUnit,item.currency,4)}{customerUnit!=null && '/'+item.unit}</td>
            <td className="ad-num">{money(item.supplierCents,item.currency,4)}</td>
            <td className="ad-num font-semibold">{money(item.totalCents,item.currency)}</td>
            <td className="ad-num" data-loss={(margin!=null && margin<0)||undefined}>{marginLabel(margin)}</td>
          </tr>;
        })}</tbody>
      </table></div>
    </>}
    {row ? <AdminDrawer title={row.label} subtitle={row.scenario} busy={locked} onClose={closeDetail}>
      <div className="pc-wrapper space-y-3">
        <ProductDetail row={row}/>
        {notices}
        {row.billingProductKey && (row.billingProductKey === billing.selectedProductKey && productEditor ? productEditor :
          <AdminActionButton type="button" disabled={billing.interactionLocked || policyLocked || !billing.inventory?.products.some((product) => product.productKey === row.billingProductKey)}
            onClick={() => { billing.selectProduct(row.billingProductKey!); setEditorOpen(true); }}>Modifier le tarif</AdminActionButton>)}
        {!row.billingProductKey && row.policySelector && (row.id === policyEditorRow && pricingPolicySelectorKey(row.policySelector) === policyEditorKey && policyEditor
          ? policyEditor : <AdminActionButton type="button" disabled={locked || (row.totalCents == null && row.policySelector.engineId !== RECAST_PRICING_SELECTOR.engineId)}
            onClick={() => { setPolicyEditorRow(row.id); onInspectPolicy(row.policySelector!); }}>Modifier la règle</AdminActionButton>)}
      </div>
    </AdminDrawer> : notices}
    {category === 'tools' && <details className="ar-info"><summary>Historique des produits et retour à un ancien prix</summary>
      <AdminPricingHistory events={billing.history} loading={billing.historyLoading} locked={billing.interactionLocked || policyLocked}
        title="Historique des prix des produits" description="Vérifiez l’aperçu avant de rétablir un prix." emptyLabel="Aucune modification de prix."
        onPreviewRollback={billing.previewRollback} /></details>}
    {billing.preview && <AdminPricingChangePreviewDialog preview={billing.preview} busy={billing.confirming} error={billing.error?.message}
      onCancel={billing.cancelPreview} onConfirm={() => void billing.confirmPreview().then(() => inventory.mutate())} />}
  </div>;
}
