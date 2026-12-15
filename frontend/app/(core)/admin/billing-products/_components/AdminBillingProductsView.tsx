'use client';
import { PricingWarnings } from '@/components/admin-system/pricing/PricingWarnings';

import { useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import { ReportTools } from '@/components/admin/reports/ReportSummary';
import { AdminEmptyState } from '@/components/admin-system/feedback/AdminEmptyState';
import { AdminLoadingPanel } from '@/components/admin-system/feedback/AdminLoadingPanel';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import { AdminDynamicToolPriceField } from '@/components/admin-system/pricing/AdminDynamicToolPriceField.client';
import { AdminPricingChangePreviewDialog } from '@/components/admin-system/pricing/AdminPricingChangePreviewDialog';
import { AdminPricingHistory } from '@/components/admin-system/pricing/AdminPricingHistory';
import { createBillingProductDraft } from '../_lib/billing-products-admin-view-model';
import { useAdminBillingProductsController } from '../_hooks/useAdminBillingProductsController';

function formatCents(cents:number, currency:string) {
  return new Intl.NumberFormat('en-US', {style:'currency',currency}).format(cents / 100);
}

export function AdminBillingProductsView() {
  const controller=useAdminBillingProductsController();
  const [openedKey,setOpenedKey]=useState<string|null>(null);
  const [status,setStatus]=useState('all');
  const [type,setType]=useState('all');
  const {inventory,selectedProduct:product,draft,interactionLocked:locked}=controller;
  const rows=controller.filteredProducts
    .map(item=>({...item,multiplier:createBillingProductDraft(item).dynamicPriceMultiplier}))
    .filter(item=>status==='all' || (status==='active')===item.active)
    .filter(item=>type==='all' || (type==='fixed')===(item.multiplier===undefined));
  const open=(key:string)=>{
    if (locked) return;
    controller.selectProduct(key);
    setOpenedKey(key);
  };
  const editorOpen=openedKey===product?.productKey && Boolean(draft);
  const alerts=<>
    {controller.error && <AdminNotice tone="error"><span role="alert">{controller.error.message}</span></AdminNotice>}
    {controller.notice && <AdminNotice tone="success">{controller.notice}</AdminNotice>}
    {controller.postCommitWarning && <AdminNotice tone="warning">{controller.postCommitWarning.message}</AdminNotice>}
  </>;
  return <div className="ar-report pc-page">
    <header className="ad-heading">
      <h1>Produits facturés</h1>
      <ReportTools>
        <button type="button" className="ad-button" onClick={()=>void controller.refresh()} disabled={controller.refreshing || controller.refreshLocked}>
          <RefreshCw size={14} className={controller.refreshing?'motion-safe:animate-spin':''}/>Actualiser
        </button>
      </ReportTools>
    </header>
    <p className="ar-note">Tarifs fixes et variables des outils. Ouvrez un produit pour préparer une modification et en vérifier les effets.</p>
    {!editorOpen && alerts}
    <PricingWarnings warnings={inventory?.warnings??[]}/>
    {controller.loading ? <AdminLoadingPanel rows={6}/> : inventory ?
      <div className="pc-catalogue">
        <div className="ad-filter">
          <label className="ad-search pc-product-search"><Search size={15}/>
            <input type="search" className="ad-input" aria-label="Rechercher un produit facturé" placeholder="Nom, identifiant, outil…"
              value={controller.query} onChange={event=>controller.setQuery(event.target.value)} disabled={controller.refreshLocked}/>
          </label>
          <select className="ad-input" value={type} onChange={event=>setType(event.target.value)} aria-label="Type de tarif" disabled={controller.refreshLocked}>
            <option value="all">Tous les tarifs</option><option value="fixed">Prix fixe</option><option value="dynamic">Minimum et coefficient</option>
          </select>
          <select className="ad-input" value={status} onChange={event=>setStatus(event.target.value)} aria-label="État du produit" disabled={controller.refreshLocked}>
            <option value="all">Tous les états</option><option value="active">Actifs</option><option value="inactive">Inactifs</option>
          </select>
        </div>
        <p className="pc-explain"><span>{rows.length} sur {inventory.products.length} produits · {inventory.historicalProductCount} anciennes références en lecture seule</span>
          <span>{inventory.databaseStatus==='loaded'?'Catalogue à jour':'Base indisponible'}</span>
        </p>
        <div className="ad-grid pc-price-grid" data-testid="billing-products-inventory">
          {rows.length ? <table aria-label="Produits facturés"><thead>
            <tr><th>Produit</th><th>Identifiant</th><th>Outil</th><th>Unité</th><th className="ad-num">Tarif</th><th className="ad-num">Coefficient</th><th>État</th></tr>
          </thead><tbody>
            {rows.map(item=><tr key={item.productKey} data-selectable={!locked||undefined} data-selected={openedKey===item.productKey && editorOpen || undefined}
              onClick={()=>open(item.productKey)}>
              <td><button className="pc-open ad-clip" title={item.label} disabled={locked} type="button">{item.label}</button></td>
              <td><span className="ad-clip pc-scenario font-mono text-xs" title={item.productKey}>{item.productKey}</span></td>
              <td>{item.surface}</td><td>{item.unitKind}</td>
              <td className="ad-num">{item.multiplier!==undefined?'min. ':''}<strong>{formatCents(item.unitPriceCents,item.currency)}</strong></td>
              <td className="ad-num">{item.multiplier===undefined?'Fixe':'× '+item.multiplier}</td>
              <td><span className="ad-dot" data-tone={item.active?'good':'warn'}>{item.active?'Actif':'Inactif'}</span></td>
            </tr>)}
          </tbody></table> : <p className="ar-empty" role="status">Aucun produit trouvé.</p>}
        </div>
      </div> : <AdminEmptyState>Catalogue des produits indisponible.</AdminEmptyState>}
    <details className="ar-info">
      <summary>Historique des produits et restauration</summary>
      <AdminPricingHistory events={controller.history} title="Historique des prix"
        description="Pour rétablir les prix antérieurs, vérifiez l’aperçu calculé à partir de la version enregistrée."
        emptyLabel="Aucune modification enregistrée." loading={controller.historyLoading} locked={locked} onPreviewRollback={controller.previewRollback}/>
    </details>
    {editorOpen && draft && product && <AdminDrawer title={product.label} subtitle={product.productKey}
      busy={controller.refreshLocked} onClose={()=>setOpenedKey(null)}>
      <div className="pc-wrapper pc-editor space-y-4">
        <p className="ar-note">{product.surface} · {product.unitKind} · {draft.dynamicPriceMultiplier===undefined?'Prix actuel':'Minimum actuel'} {formatCents(product.unitPriceCents,product.currency)}</p>
        {alerts}
        <label className="block space-y-1">
          <span className="block">Libellé</span>
          <input className="ad-input w-full" value={draft.label} disabled={locked} onChange={e=>controller.updateDraft('label',e.target.value)}/>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1"><span className="block">Devise</span>
            <input className="ad-input w-full" value={draft.currency} disabled={locked} onChange={e=>controller.updateDraft('currency',e.target.value)}/>
          </label>
          <label className="block space-y-1"><span className="block">{draft.dynamicPriceMultiplier===undefined?'Prix':'Minimum'} en centimes</span>
            <input className="ad-input w-full" aria-label="Prix du produit en centimes" type="number" step={1} min={0} required
              value={draft.unitPriceCents} disabled={locked} onChange={e=>controller.updateDraft('unitPriceCents',e.target.value)}/>
          </label>
        </div>
        <AdminDynamicToolPriceField value={draft.dynamicPriceMultiplier} disabled={locked} onChange={value=>controller.updateDraft('dynamicPriceMultiplier',value)}/>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={draft.active} disabled={locked} onChange={e=>controller.updateActive(e.target.checked)}/>
          Activer la facturation de ce produit
        </label>
        <p className="ar-note">Le serveur calcule le prix pour chaque scénario. Une confirmation sera nécessaire pour appliquer les changements.</p>
        <button type="button" className="ad-button" data-primary onClick={controller.previewDraft} disabled={locked}>
          {controller.previewing?'Calcul en cours…':'Prévisualiser le produit'}
        </button>
      </div>
    </AdminDrawer>}
    {controller.preview && <AdminPricingChangePreviewDialog preview={controller.preview}
      onConfirm={()=>void controller.confirmPreview().then(saved=>{if(saved) setOpenedKey(null);})} onCancel={controller.cancelPreview}
      busy={controller.confirming} error={controller.error?.message}/>}
  </div>;
}
