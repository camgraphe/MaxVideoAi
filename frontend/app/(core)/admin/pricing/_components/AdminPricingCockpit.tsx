'use client';
import { PricingWarnings } from '@/components/admin-system/pricing/PricingWarnings';

import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useSWRConfig } from 'swr';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import { ReportTools } from '@/components/admin/reports/ReportSummary';
import { AdminEmptyState } from '@/components/admin-system/feedback/AdminEmptyState';
import { AdminLoadingPanel } from '@/components/admin-system/feedback/AdminLoadingPanel';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import { AdminPricingChangePreviewDialog } from '@/components/admin-system/pricing/AdminPricingChangePreviewDialog';
import { AdminPricingHistory } from '@/components/admin-system/pricing/AdminPricingHistory';
import { AdminActionLink } from '@/components/admin-system/shell/AdminActionLink';
import { AdminSection } from '@/components/admin-system/shell/AdminSection';
import { buildLoginHref } from '@/lib/auth-entry-href';
import { useAdminPricingCockpitController } from '../_hooks/useAdminPricingCockpitController';
import {
  pricingPolicyRowKey, pricingPolicySelectorKey, providerComparisonPolicySelectorKey,
  type ProviderCostComparisonRowView,
} from '../_lib/pricing-cockpit-view-model';
import { PricingPolicyInspector } from './PricingPolicyInspector';
import { PricingPolicyTable } from './PricingPolicyTable';
import { ProviderPriceComparisonTable } from './ProviderPriceComparisonTable';
import { ProductPricingTable } from './ProductPricingTable.client';
import { ProductPolicyEditor } from './ProductPolicyEditor.client';
import { TariffBatchPanel } from './TariffBatchPanel.client';

const tabs = ['comparison','rules','history'] as const;
const categories = [['video','Vidéo'],['image','Image'],['audio','Audio'],['tools','Outils'],['storyboard','Storyboard']] as const;

export function AdminPricingCockpit() {
  const controller = useAdminPricingCockpitController();
  const { mutate } = useSWRConfig();
  const refresh = async () => {
    await Promise.all([controller.refresh(), mutate(
      (key) => typeof key === 'string' && (key.startsWith('/api/admin/pricing/tariffs/') || key.startsWith('/api/admin/pricing/products') || key.startsWith('/api/admin/billing-products')),
      undefined, { revalidate: true },
    )]);
  };
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]>('comparison');
  const [category, setCategory] = useState<(typeof categories)[number][0]>('video');
  const [productLocked, setProductLocked] = useState(false);
  const [productPolicyKey, setProductPolicyKey] = useState<string | null>(null);
  const [inspectorKey, setInspectorKey] = useState<string | null>(null);
  const inventoryRows = controller.inventory?.rows ?? [];
  const databaseOverrideCount = inventoryRows.filter(row=>row.databaseOverride).length;
  const title = {comparison:'Prix et marges', rules:'Règles', history:'Historique'};
  const selectPolicyRow = (key:string) => {
    controller.selectRow(key);
    setInspectorKey(key);
  };
  const inspectComparison = (row:ProviderCostComparisonRowView) => {
    const key = providerComparisonPolicySelectorKey(row);
    const matches = inventoryRows.some(rule=>pricingPolicyRowKey(rule)===key);
    controller.setFilters({query:matches?'':row.engineId,source:'all',status:'all'});
    if (matches) selectPolicyRow(key);
    else setInspectorKey(key);
    setActiveTab('rules');
  };
  const busy = productLocked || controller.refreshLocked;
  const dismiss = ()=>{ if (!busy) setInspectorKey(null); };
  const inspector = activeTab==='rules' && inspectorKey!==null && controller.selectedKey===inspectorKey;
  const historical = controller.inventory?.modelTariffsActive === true;
  return <div className="ar-report pc-page">
    <header className="ad-heading">
      <h1>Tarifs</h1>
      <ReportTools>
        <button type="button" className="ad-button" onClick={()=>void refresh()}
          disabled={controller.refreshing || controller.refreshLocked || productLocked}>
          <RefreshCw size={14} className={controller.refreshing?'motion-safe:animate-spin':''}/>Actualiser
        </button>
      </ReportTools>
    </header>
    <TariffBatchPanel/>
    <section className="ar-tabs">
      <header>
        <div role="tablist" aria-label="Gestion des tarifs">
          {tabs.map((id,index)=><button type="button" key={id} role="tab" id={`pricing-tab-${id}`}
            aria-selected={activeTab===id} aria-controls={`pricing-panel-${id}`}
            tabIndex={activeTab===id?0:-1} disabled={busy} onClick={()=>setActiveTab(id)}
            onKeyDown={event=>{
              const keys:Record<string,number>={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:tabs.length-1};
              if(!Object.hasOwn(keys,event.key)) return;
              event.preventDefault();
              const next=tabs[(keys[event.key]+tabs.length)%tabs.length];
              setActiveTab(next);
              document.getElementById(`pricing-tab-${next}`)?.focus();
            }}>{title[id]}</button>)}
        </div>
        {activeTab==='comparison' && <div className="ad-switch" role="group" aria-label="Type de création">
          {categories.map(([id,label])=><button type="button" key={id} disabled={busy} aria-pressed={category===id}
            onClick={()=>{setCategory(id);setProductPolicyKey(null);}}>{label}</button>)}
        </div>}
      </header>
      <PricingWarnings warnings={controller.inventory?.warnings??[]}/>
      {!inspector && controller.error && <AdminNotice tone="error">{controller.error.message}</AdminNotice>}
      {controller.postCommitWarning && <AdminNotice tone="warning">{controller.postCommitWarning.message}</AdminNotice>}
      {controller.notice && <AdminNotice tone="success">{controller.notice}</AdminNotice>}
      {controller.loading ? <AdminLoadingPanel rows={6}/> : !controller.inventory ?
        <AdminEmptyState>Tarifs indisponibles. Actualisez la page ou reconnectez-vous pour charger les prix en vigueur.
          <span className="mt-3 block"><AdminActionLink href={buildLoginHref({mode:'signin',nextPath:'/admin/pricing'})}>
            Se reconnecter
          </AdminActionLink></span>
        </AdminEmptyState> : <>
          <div id="pricing-panel-comparison" role="tabpanel" aria-labelledby="pricing-tab-comparison" hidden={activeTab!=='comparison'}>
            {activeTab==='comparison' && (category==='video' || category==='image' ?
              <ProviderPriceComparisonTable key={category} fixedMediaType={category}
                rows={controller.inventory.providerComparisons.filter(row=>row.mediaType===category)}
                disabled={controller.interactionLocked} onInspect={inspectComparison} onSaved={controller.refresh}/>
              : <ProductPricingTable key={category} category={category} onLock={setProductLocked}
                policyLocked={controller.interactionLocked} policyEditorKey={productPolicyKey}
                audioAction={controller.audioAction} onPreviewAudio={()=>void controller.openPreview('audio')}
                policyEditor={productPolicyKey && controller.selectedKey===productPolicyKey && controller.selectedRow && controller.draft ?
                  <ProductPolicyEditor row={controller.selectedRow} draft={controller.draft} locked={controller.interactionLocked}
                    busy={controller.previewing||controller.confirming} onChange={controller.updateDraft}
                    onPreview={()=>void controller.openPreview('save')} onClose={()=>setProductPolicyKey(null)}/> : null}
                onInspectPolicy={selector=>{
                  controller.setFilters({query:'',source:'all',status:'all'});
                  const key=pricingPolicySelectorKey(selector);
                  controller.selectRow(key,true);
                  setProductPolicyKey(key);
                }}/>)}
          </div>
          <div id="pricing-panel-rules" role="tabpanel" aria-labelledby="pricing-tab-rules" hidden={activeTab!=='rules'}>
            {activeTab==='rules' && <AdminSection title={`${controller.rows.length} sur ${inventoryRows.length} règles · ${databaseOverrideCount} personnalisées`}
              className="pc-rules" description={historical?'Anciennes formules en lecture seule. Modifiez les prix dans Vidéo et Image.':
                'Chaque modification passe par un aperçu, puis une confirmation.'}
              action={<span className="ar-note">{controller.inventory.versionedPolicyVersion}</span>}>
              {inspectorKey && !inspector && <p className="ar-alert" role="status">Aucune règle exacte pour ce scénario. Sélectionnez une règle dans la liste.</p>}
              <PricingPolicyTable rows={controller.rows} filters={controller.filters}
                onFiltersChange={filters=>{setInspectorKey(null);controller.setFilters(filters);}}
                selectedKey={inspectorKey} onSelect={selectPolicyRow} disabled={controller.interactionLocked} historical={historical}/>
              {inspector && controller.selectedRow && controller.draft && !controller.preview &&
                <AdminDrawer title="Règle tarifaire" subtitle={controller.draft.id} busy={controller.previewing||controller.confirming} onClose={dismiss}>
                  {controller.error && <AdminNotice tone="error">{controller.error.message}</AdminNotice>}
                  <PricingPolicyInspector row={controller.selectedRow} draft={controller.draft} historical={historical}
                    busy={controller.previewing||controller.confirming} locked={controller.interactionLocked||historical}
                    onChange={controller.updateDraft} onPreview={()=>void controller.openPreview('save')}
                    onPreviewDelete={()=>void controller.openPreview('delete')}/>
                </AdminDrawer>}
            </AdminSection>}
          </div>
          <div id="pricing-panel-history" role="tabpanel" aria-labelledby="pricing-tab-history" hidden={activeTab!=='history'}>
            {activeTab==='history' && <AdminPricingHistory events={controller.history}
              title="Historique des règles tarifaires" description="Vérifiez l’impact d’un retour à une version précédente avant de confirmer."
              emptyLabel="Aucune modification de règle enregistrée." loading={controller.historyLoading}
              locked={controller.interactionLocked||historical} onPreviewRollback={controller.previewRollback}/>}
          </div>
        </>}
    </section>
    {controller.preview && <AdminPricingChangePreviewDialog preview={controller.preview}
      onConfirm={()=>void controller.confirmPreview().then(() => mutate(
        key=>typeof key==='string' && key.startsWith('/api/admin/pricing/products'),undefined,{revalidate:true},
      ))}
      onCancel={controller.cancelPreview} busy={controller.confirming} error={controller.error?.message}/>}
  </div>;
}
