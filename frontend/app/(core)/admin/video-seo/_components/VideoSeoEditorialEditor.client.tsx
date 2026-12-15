'use client';

import { useState, useTransition, useEffect, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { watchEditorialAdvice } from '@/lib/seo/watch-prompt';
import type { SeoItem } from '../_lib/inventory';
import { authFetch } from '@/lib/authFetch';
import type { VideoSeoEditorialEntry, VideoSeoIntent, VideoSeoStatus } from '@/config/video-seo-editorial';

type VideoSeoEditorialEditorProps = {
  editorial: VideoSeoEditorialEntry;
  inventory: SeoItem[];
  hasPrompt: boolean;
  onDirty: (dirty:boolean)=>void;
  onSaving: (saving:boolean)=>void;
};

type TextEditorialField = Exclude<keyof VideoSeoEditorialEntry, 'showSourceImages'>;

const SEO_STATUSES: VideoSeoStatus[] = ['candidate', 'draft', 'needs_edits', 'approved', 'disabled'];
const SEO_INTENTS: VideoSeoIntent[] = ['prompt-example', 'model-demo', 'product-ad', 'camera-motion', 'image-to-video', 'audio-enabled'];

export function VideoSeoEditorialEditor({ inventory, hasPrompt, editorial, onDirty, onSaving }: VideoSeoEditorialEditorProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<VideoSeoEditorialEntry>(editorial);
  const [saving, setSaving] = useState(false);
  const [pending, startTransition] = useTransition();
  useEffect(()=>onSaving(saving || pending),[onSaving,saving,pending]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canonicalSlugUnlocked, setCanonicalSlugUnlocked] = useState(false);
  const [confirmCanonicalSlugChange, setConfirmCanonicalSlugChange] = useState(false);
  const advice = watchEditorialAdvice(draft, hasPrompt, inventory);
  const existingCanonicalSlug = editorial.canonicalSlug?.trim() ?? '';
  const draftCanonicalSlug = draft.canonicalSlug?.trim() ?? '';
  const hasExistingCanonicalSlug = existingCanonicalSlug.length > 0;
  const canonicalSlugChanged = hasExistingCanonicalSlug && draftCanonicalSlug !== existingCanonicalSlug;

  function updateField(field: TextEditorialField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function updateBooleanField(field: 'showSourceImages', value: boolean) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || saving) return;
    if (draft.seoStatus !== editorial.seoStatus && ['approved','disabled'].includes(draft.seoStatus) &&
      !window.confirm(draft.seoStatus === 'approved' ? 'Approuver cette fiche pour le sitemap si les contrôles sont satisfaits ?' :
        'Désactiver cette fiche SEO et la retirer du sitemap ?')) return;
    setSaving(true);
    setMessage(null);
    setError(null);

    if (canonicalSlugChanged && (!canonicalSlugUnlocked || !confirmCanonicalSlugChange)) {
      setSaving(false);
      setError('Déverrouille le lien et confirme le changement d’adresse avant d’enregistrer.');
      return;
    }

    try {
      const response = await authFetch(`/api/admin/video-seo/${encodeURIComponent(draft.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...draft,
          allowCanonicalSlugChange: canonicalSlugChanged && canonicalSlugUnlocked && confirmCanonicalSlugChange,
        }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.ok) {
        throw new Error(json?.error ?? 'Échec de l’enregistrement de la fiche');
      }
      if (json.editorial) {
        setDraft(json.editorial);
        setCanonicalSlugUnlocked(false);
        setConfirmCanonicalSlugChange(false);
      }
      onDirty(false);
      setMessage('Fiche enregistrée. L’inclusion dans le sitemap dépend des contrôles.');
      startTransition(() => router.refresh());
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Échec de l’enregistrement de la fiche');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} onChange={()=>{onDirty(true);setMessage(null);}} className="vs-editor">
      <fieldset disabled={saving || pending} className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <SelectField
          label="État SEO"
          value={draft.seoStatus}
          options={SEO_STATUSES}
          onChange={(event) => updateField('seoStatus', event.currentTarget.value)}
        />
        <SelectField
          label="Intention"
          value={draft.intent}
          options={SEO_INTENTS}
          onChange={(event) => updateField('intent', event.currentTarget.value)}
        />
        <TextField label="Mot-clé cible" value={draft.targetKeyword} onChange={(value) => updateField('targetKeyword', value)} />
        <TextField label="Identifiant du modèle" value={draft.modelSlug} onChange={(value) => updateField('modelSlug', value)} />
        <TextField label="Identifiant de la galerie" value={draft.examplesSlug} onChange={(value) => updateField('examplesSlug', value)} />
        <div className="md:col-span-2">
          <TextField
            label="Adresse canonique · identifiant"
            value={draft.canonicalSlug ?? ''}
            disabled={hasExistingCanonicalSlug && !canonicalSlugUnlocked}
            onChange={(value) => updateField('canonicalSlug', value)}
          />
          {hasExistingCanonicalSlug ? (
            <div className="mt-2 space-y-2 rounded-input border border-hairline bg-bg/60 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs text-text-muted">
                  L’adresse canonique est verrouillée pour éviter une modification accidentelle.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCanonicalSlugUnlocked((current) => !current);
                    setConfirmCanonicalSlugChange(false);
                  }}
                  className="text-xs font-semibold text-text-primary underline-offset-2 hover:underline"
                >
                  {canonicalSlugUnlocked ? 'Verrouiller' : 'Déverrouiller'}
                </button>
              </div>
              {canonicalSlugUnlocked ? (
                <label className="flex items-start gap-2 text-xs text-text-secondary">
                  <input
                    type="checkbox"
                    checked={confirmCanonicalSlugChange}
                    onChange={(event) => setConfirmCanonicalSlugChange(event.currentTarget.checked)}
                    className="mt-0.5"
                  />
                  <span>Je confirme le changement d’adresse canonique. Google peut devoir explorer de nouveau cette page.</span>
                </label>
              ) : null}
            </div>
          ) : null}
        </div>
        <TextField label="VideoObject.name" value={draft.videoObjectName} onChange={(value) => updateField('videoObjectName', value)} />
      </div>
      <TextField label="Titre SEO" value={draft.seoTitle} onChange={(value) => updateField('seoTitle', value)} />
      <section className="space-y-2 rounded-input border border-hairline bg-bg/60 p-3 text-xs">
        <h3 className="font-semibold">Aperçu du titre après approbation et éligibilité</h3>
        <p className="vs-serp">{advice.title}</p>
        {advice.warnings.length > 0 && <ul className="list-disc space-y-1 pl-4 text-text-secondary">
          {advice.warnings.map(message => <li key={message}>{message}</li>)}
        </ul>}
        <p className="text-text-muted">Vérifiez le modèle, la scène et le prompt affiché. Google peut adapter le titre.</p>
      </section>
      <TextField label="H1" value={draft.h1} onChange={(value) => updateField('h1', value)} />
      <TextareaField label="Méta-description" value={draft.metaDescription} onChange={(value) => updateField('metaDescription', value)} rows={3} />
      <TextareaField label="Présentation courte" value={draft.shortDescription} onChange={(value) => updateField('shortDescription', value)} rows={4} />
      <TextareaField
        label="Explication du prompt"
        value={draft.editorialPromptBreakdown ?? ''}
        onChange={(value) => updateField('editorialPromptBreakdown', value)}
        rows={5}
      />
      {hasPrompt && advice.note && <details className="ar-info">
        <summary>Aperçu de l’explication sous le prompt</summary>
        <p className="whitespace-pre-line break-words">{advice.note}</p>
      </details>}
      <label className="flex items-start gap-2 rounded-input border border-hairline bg-bg/60 px-3 py-2 text-xs text-text-secondary">
        <input
          type="checkbox"
          checked={Boolean(draft.showSourceImages)}
          onChange={(event) => updateBooleanField('showSourceImages', event.currentTarget.checked)}
          className="mt-0.5"
        />
        <span>
          Afficher les images sources publiques et stables sur les pages vidéo éligibles.
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={saving || pending}>
          {saving || pending ? 'Enregistrement…' : 'Enregistrer la fiche'}
        </Button>
        {message ? <p role="status" className="text-sm font-medium text-success">{message}</p> : null}
        {error ? <p role="alert" className="text-sm font-medium text-error">{error}</p> : null}
      </div>
      </fieldset>
    </form>
  );
}

function TextField({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="block text-xs font-medium text-text-secondary">
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        disabled={disabled}
        className="mt-1 w-full rounded-input border border-hairline bg-bg px-3 py-2 text-sm normal-case tracking-normal text-text-primary outline-none transition focus:border-border-hover focus:ring-2 focus:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60"
      />
    </label>
  );
}

function TextareaField({
  label,
  value,
  onChange,
  rows,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows: number;
}) {
  return (
    <label className="block text-xs font-medium text-text-secondary">
      {label}
      <textarea
        value={value}
        rows={rows}
        onChange={(event) => onChange(event.currentTarget.value)}
        className="mt-1 w-full rounded-input border border-hairline bg-bg px-3 py-2 text-sm normal-case tracking-normal text-text-primary outline-none transition focus:border-border-hover focus:ring-2 focus:ring-ring/30"
      />
    </label>
  );
}

const optionLabels:Record<string,string> = {
  draft:'Brouillon',approved:'Approuvée',candidate:'Candidate',needs_edits:'À modifier',disabled:'Désactivée',
  'prompt-example':'Exemple de prompt','model-demo':'Démonstration de modèle','product-ad':'Publicité produit',
  'camera-motion':'Mouvement de caméra','image-to-video':'Image vers vidéo','audio-enabled':'Avec audio',
};

function SelectField<TValue extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: TValue;
  options: readonly TValue[];
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
}) {
  return (
    <label className="block text-xs font-medium text-text-secondary">
      {label}
      <select
        value={value}
        onChange={onChange}
        className="mt-1 w-full rounded-input border border-hairline bg-bg px-3 py-2 text-sm normal-case tracking-normal text-text-primary outline-none transition focus:border-border-hover focus:ring-2 focus:ring-ring/30"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {optionLabels[option] ?? option}
          </option>
        ))}
      </select>
    </label>
  );
}
