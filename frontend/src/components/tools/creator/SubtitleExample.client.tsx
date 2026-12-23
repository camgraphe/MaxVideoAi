'use client';
import { lazy, Suspense, useState } from 'react';
import { Play, X } from 'lucide-react';
import { CreatorInspiration } from './CreatorWorkbench.client';
import '../creator-marketing/subtitle-demo.css';
import styles from './creator-workspace.module.css';

const Demo = lazy(() => import('../creator-marketing/SubtitleResultDemo.client')
  .then(module => ({ default: module.SubtitleResultDemo })));

const labels = {
  en: ['Compare 3 styles on a 12 s scene', 'Close the example'],
  fr: ['Comparer 3 styles sur une scène de 12 s', 'Fermer l’exemple'],
  es: ['Compara 3 estilos en una escena de 12 s', 'Cerrar el ejemplo'],
};

/** A local playback choice. The example is never a transcription source. */
export function SubtitleExample({ locale }: { locale: string }) {
  const [open, setOpen] = useState(false);
  const copy = locale.startsWith('fr') ? labels.fr : locale.startsWith('es') ? labels.es : labels.en;
  const Icon = open ? X : Play;
  const cover = <CreatorInspiration locale={locale} toolId="subtitles" />;
  return <div className={styles.example}>
    <button className={styles.previewSwitch} type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      <Icon aria-hidden="true" size={16} />{open ? copy[1] : copy[0]}
    </button>
    {open ? <Suspense fallback={cover}><Demo locale={locale} /></Suspense> : cover}
  </div>;
}
