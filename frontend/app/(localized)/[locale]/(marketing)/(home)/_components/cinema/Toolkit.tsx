import { ToolGuideMenu } from '@/components/tools/landing/ToolGuideMenu';
import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import { CREATOR_TOOLBOX, TOOLBOX } from '@/src/lib/toolbox/catalogue';
import { isCreatorToolPublic } from '@/lib/toolbox/creator-availability';
import { getToolArtwork } from '@/src/components/tools/toolbox-art';
import { words, type Language } from './locale';
import { Path } from './Paths';

export const toolOrder = [
  'character-builder','angle','upscale','storyboard','subtitles','lip-sync','motion-transfer','product-photo-editor',
  'product-video-editor','background-removal','restore-video','denoise','video-focus-fix','fix-blur','smooth-motion',
] as const;

export function Toolkit({ locale, preview }: Language & { preview: string | null }) {
  const t = words(locale);
  const items = [...TOOLBOX, ...CREATOR_TOOLBOX.filter(tool => isCreatorToolPublic(tool.id))];
  const labels = {
    en: ['Character Studio','Angle','AI Upscale','Storyboard','Video Subtitles','Lip Sync','Motion Transfer','Product Photo Editor','Product Video Editor','Background Removal','Restore Video','Denoise Video','Fix Focus','Fix Motion Blur','Smooth Motion'],
    fr: ['Character Studio','Angle de vue','Agrandir par IA','Storyboard','Sous-titres','Synchro labiale','Transfert de mouvement','Retouche photo produit','Montage vidéo produit','Détourage','Restauration','Réduction du bruit','Mise au point','Flou de mouvement','Fluidité'],
    es: ['Character Studio','Ángulo de cámara','Mejorar con IA','Storyboard','Subtítulos','Sincronización labial','Transferir movimiento','Editar foto de producto','Editar video de producto','Quitar fondo','Restaurar video','Reducir ruido','Mejorar enfoque','Corregir desenfoque','Suavizar movimiento'],
  }[locale];
  function thumbnail(id: string) {
    const source = getToolArtwork(id);
    if (preview && id === 'character-builder') {
      return <img src={preview + '/assets/character-studio-cast-v1.webp'} alt="" aria-hidden="true" width={84} height={84} loading="lazy" decoding="async" />;
    }
    return source && <Image src={source} alt="" aria-hidden="true" width={84} height={84} sizes="84px" loading="lazy" />;
  }
  return (
    <section className="mv-panel mv-toolkit" id="toolkit" aria-labelledby="tools-title">
      <div className="mv-section-bar">
        <div><p className="mv-kicker">{t('AI video & image editing tools', 'Outils IA de retouche photo et vidéo', 'Herramientas de IA para editar fotos y videos')}</p>
          <h2 id="tools-title" className="mv-heading">{t('Fine-tune your shot.', 'Peaufinez votre plan.', 'Afina cada toma.')}</h2></div>
        <Path locale={locale} href="/tools" data-analytics-event="tool_cta_click" data-analytics-cta-location="toolbox" data-analytics-cta-name="all_tools" className="mv-inline">
          {t('Explore all tools','Tous les outils','Ver todas las herramientas')} <ArrowUpRight size={17} />
        </Path>
      </div>
      <ul className="mv-tools">
        {toolOrder.map((id,i) => {
          const tool = items.find(row => row.id === id);
          if (!tool) return null;
          return (
            <li key={id}><a href={tool.href} data-analytics-event="tool_card_click" data-analytics-cta-name={id}
              data-analytics-cta-location="toolbox" data-analytics-tool-name={id} data-analytics-tool-surface="public">
              {thumbnail(id)}
              {labels[i]}
            </a></li>
          );
        })}
        <li>
          <ToolGuideMenu locale={locale} />
        </li>
      </ul>
    </section>
  );
}
