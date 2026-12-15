import { ReportRows } from '@/components/admin/reports/ReportSummary';
import type { SeoReview } from '../_lib/inventory';
import { formatDate,formatDateTime,formatDuration } from '../_lib/video-seo-admin-helpers';

const reasons:Record<string,string> = {
  'Missing canonical':'URL canonique manquante',
  'Canonical mismatch':'URL canonique différente de l’adresse attendue',
  'Canonical conflict':'URL canonique déjà attribuée',
  'Canonical target not indexable':'La cible canonique ne peut pas être indexée',
  'Video missing from app_jobs.':'Vidéo publique introuvable.',
  'Public discovery is disabled.':'Découverte publique désactivée.',
  'Video asset URL is missing.':'Adresse vidéo manquante.',
  'Thumbnail URL is missing.':'Adresse de vignette manquante.',
  'Stable public video asset is required.':'Une adresse vidéo publique stable est nécessaire.',
  'Stable public thumbnail asset is required.':'Une vignette publique stable est nécessaire.',
  'Internal link targets are missing.':'Liens internes incomplets.',
  'Missing editorial SEO override.':'Aucune fiche éditoriale enregistrée.',
  'SEO title must not contain examples hero or model hero.':'Retire la mention technique de bannière du titre SEO.',
  'SEO title looks truncated.':'Le titre SEO semble coupé.',
  'H1 looks truncated.':'Le titre H1 semble coupé.',
  'VideoObject.name looks truncated.':'Le nom de la vidéo semble coupé.',
  'H1 is too short for a premium watch page.':'Développe le titre H1.',
  'Meta description should be between 90 and 170 characters.':'La méta-description doit comporter entre 90 et 170 caractères.',
  'Short description is too thin.':'Développe la présentation de la vidéo.',
  'VideoObject.name is duplicated.':'Ce nom de vidéo existe déjà.',
  'Video is not technically indexable.':'La vidéo ne remplit pas les conditions techniques d’indexation.',
};
function reason(value:string) {
  return reasons[value] ?? value.replace(/^Missing editorial field: (.+)\.$/,'Champ manquant · $1')
    .replace(/^Prompt is too short for video SEO \((\d+) words\)\./,'Prompt trop court ($1 mots).')
    .replace(/^SEO status is .*?; page is excluded from the video sitemap\./,'La fiche doit être approuvée pour entrer dans le sitemap.');
}
function Issues({label,items}:{label:string;items:string[]}) {
  if (!items.length) return null;
  return <section><h3>{label} · {items.length}</h3>
    <ul className="vs-issues">{items.map(text=><li key={text} title={text}>{reason(text)}</li>)}</ul>
  </section>;
}
function ScoreMeter({label,value}:{label:string;value:number}) {
  return <label className="vs-score">{label} <meter value={value} max={100}/><b>{value}/100</b></label>;
}
function go(path:string,title:string) {
  return <a target="_blank" rel="noopener noreferrer" href={path}>{title} ↗</a>;
}

export function VideoSeoChecks({row}:{row:SeoReview}) {
  const media = row.video;
  const rest = row.sitemapEligibilityReasons.filter(item=>item!=='Contract passed' &&
    !row.technicalEligibilityBlockers.includes(item) && !row.editorialQaErrors.includes(item));
  const links = [[row.modelPath,row.modelLabel || 'Modèle'],[row.examplesPath,row.examplesLabel || 'Exemples'],
    [row.parentPath,row.parentLabel || 'Page parente'],[row.entry.sourcePath,row.entry.sourceLabel]] as const;
  return <div className="vs-checks">
    <div className="ar-line">
      <strong className="ad-dot" data-tone={row.inVideoSitemap?'good':'warn'}>Sitemap · {row.inVideoSitemap?'Éligible':'Hors sélection'}</strong>
      <span>Robots · {row.robots}</span>
    </div>
    {media?.videoUrl ? <video preload="none" playsInline controls aria-label="Lecteur vidéo" poster={media.thumbUrl ?? undefined} src={media.videoUrl}/>
      : <p className="ar-empty">Vidéo publique indisponible</p>}
    <div className="ar-tools">
      {go(row.watchPath,'Page vidéo')}{go(row.auditPath,'Génération')}
      {media?.videoUrl && go(media.videoUrl,'Fichier vidéo')}{media?.thumbUrl && go(media.thumbUrl,'Vignette')}
    </div>
    <Issues label="Blocages techniques" items={row.technicalEligibilityBlockers}/>
    <Issues label="Erreurs éditoriales" items={row.editorialQaErrors}/>
    <Issues label="Autres contrôles" items={rest}/>
    {!row.technicalEligibilityBlockers.length && !row.editorialQaErrors.length && <p className="ar-note">Aucune erreur éditoriale ou technique détectée.</p>}
    <section>
      <h3>Aperçu du résultat de recherche</h3>
      <small>{row.watchUrl}</small>
      <p className="vs-serp">{row.previewSerpTitle}</p>
      <p>{row.previewSerpDescription}</p>
    </section>
    <div>
      <ScoreMeter label="Complétude" value={row.completenessScore}/>
      <ScoreMeter label="Différenciation" value={row.differentiationScore}/>
    </div>
    <details className="ar-info"><summary>Adresses canoniques et liens internes</summary>
      <ReportRows rows={[
        ['Adresse canonique',row.canonicalUrl ?? 'Manquante'],['Adresse attendue',row.expectedCanonicalUrl],
        ['Canonique',row.canonicalBlockers.length ? row.canonicalBlockers.map(reason).join(' · ') : 'Conforme'],
        ['Liens internes',row.internalLinkTargets?'Complets':'À compléter'],['Vidéos associées',row.relatedCount],
      ]}/>
      <div className="ar-tools">{links.map(([href,title],i)=>href?<span key={i}>{go(href,title || href)}</span>:null)}</div>
    </details>
    <details className="ar-info"><summary>Source, média et contenu généré</summary>
      <ReportRows rows={[
        ['Fiche',row.editorialSourceLabel==='DB override'?'Version enregistrée':'Configuration d’origine'],
        ['Identifiant',row.entry.id],['Famille',row.entry.engineFamily],['Créée le',formatDateTime(media?.createdAt)],
        ['Publication cible',formatDate(row.entry.publishedAt)],['Visibilité',media?.visibility==='public'?'Publique':'Privée ou manquante'],
        ['Découverte',media?.indexable?'Activée':'Désactivée'],['Adresse vidéo stable',row.stableVideoAsset?'Oui':'Non'],
        ['Vignette stable',row.stableThumbnailAsset?'Oui':'Non'],['Format',media?.aspectRatio],['Durée',formatDuration(media?.durationSec)],
        ['Son',media?.hasAudio == null ? null : media.hasAudio?'Oui':'Non'],['Mots du prompt',row.promptWordCount],
        ['Mot-clé cible',row.targetKeyword],['VideoObject.name',row.videoObjectName],['Introduction',row.generatedIntro],
      ]}/>
    </details>
  </div>;
}
