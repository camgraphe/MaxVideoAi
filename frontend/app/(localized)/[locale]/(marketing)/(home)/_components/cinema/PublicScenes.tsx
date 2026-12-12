import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import demonstrations from '@/config/model-cinematic-happywan-demos.json';
import { isRuntimeModelPagePublished } from '@/config/model-runtime';
import { Path } from './Paths';
import { words, type Language } from './locale';

// The public fallback points to the exact demonstrations on the model pages.
// It never loads an original movie, passes model prompts to the client or uses a review origin.
const POSTER = /^https:\/\/media\.maxvideoai\.com\/editorial\/public\/model-examples\/happywan-modes\/[a-f0-9]{64}\.webp$/;
const assets: Record<string, { kind: string; poster?: string; durationSeconds?: number }> = demonstrations.assets;

function posterFor(asset: string) {
  const poster = assets[asset]?.poster;
  return poster && POSTER.test(poster) ? poster : null;
}

export function PublicScenes({ locale }: Language) {
  const t = words(locale);
  const extraSeconds = Math.round(assets[demonstrations.models.happywan.extend.result]?.durationSeconds ?? 0);
  const examples = [
    { model: 'happywan-prime', action: 'create', label: t('Create', 'Créer', 'Crear'),
      task: t('Animate a still image', 'Animez une image', 'Anima una imagen'),
      link: t('See the starting image', 'Voir l’image de départ', 'Ver la imagen inicial') },
    { model: 'happywan-prime', action: 'modify', label: t('Edit', 'Modifier', 'Editar'),
      task: t('Change the backdrop', 'Changez le décor', 'Cambia el fondo'),
      link: t('Compare both versions', 'Comparer avant et après', 'Comparar las dos versiones') },
    { model: 'happywan', action: 'extend', label: t('Extend', 'Prolonger', 'Extender'),
      task: t('Add a new ending', 'Ajoutez une suite', 'Dale otro final'),
      link: extraSeconds ? t(`See the extra ${extraSeconds} seconds`, `Voir les ${extraSeconds} s ajoutées`, `Ver los ${extraSeconds} segundos extra`)
        : t('See the continuation', 'Voir la suite', 'Ver la continuación') },
  ] as const;

  return (
    <section className="mv-cuts mv-public-scenes" id="one-scene" data-expanded="none" aria-labelledby="cuts-heading">
      <h2 className="sr-only" id="cuts-heading">
        {t('Create, edit or extend an AI video', 'Créer, modifier et prolonger une vidéo IA', 'Crea, edita y extiende un video con IA')}
      </h2>
      {examples.map(({ model, action, label, task, link }) => {
        const demo = demonstrations.models[model][action];
        const poster = demo.reviewed && isRuntimeModelPagePublished(model) && posterFor(demo.result);
        const before = action === 'modify' && demo.reviewed && posterFor(demo.sources[0]);
        return (
          <article key={action} id={action === 'create' ? 'create' : undefined} className="mv-cut">
            {poster && (
              <div className="mv-cut-cover">
                {before && <Image src={before} fill sizes="(max-width: 767px) 100vw, 42vw" loading="lazy" alt="" aria-hidden="true" />}
                <Image src={poster} fill sizes="(max-width: 767px) 100vw, 42vw" loading="lazy" alt="" aria-hidden="true" />
              </div>
            )}
            <h3>
              <Path locale={locale} href={poster ? `/models/${model}#capability-${action}` : '/workflows'}>
                <span>{label}</span>
                <ArrowUpRight size={34} aria-hidden />
                <small>{task}</small>
                <em>
                  {poster ? link : t('View guide', 'Voir le guide', 'Ver la guía')}
                </em>
              </Path>
            </h3>
          </article>
        );
      })}
    </section>
  );
}
