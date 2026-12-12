import { ChevronDown } from 'lucide-react';
import type { questions } from './faq-content';
import { words, type Language } from './locale';
import { Path } from './Paths';

export function Questions({ locale, faq, credit }: Language & { faq: ReturnType<typeof questions>; credit: string }) {
  const t = words(locale);
  const mid = Math.ceil(faq.length/2);
  return (
    <section className="mv-panel mv-faq" id="questions" aria-labelledby="faq-title">
      <div>
        <p className="mv-kicker">{t('FAQ','FAQ','Preguntas frecuentes')}</p>
        <h2 className="mv-heading" id="faq-title">{t('Questions about AI video?', 'Une question sur la vidéo IA ?', '¿Dudas sobre video con IA?')}</h2>
        <Path className="mv-inline" locale={locale} href="/pricing">{t('See pricing','Voir les tarifs','Ver precios')} ↗</Path>
      </div>
      {[faq.slice(0,mid),faq.slice(mid)].map((column, i) => <div key={i}>
        {column.map(({question,answer,href,label}) =>
          <details key={question} name="mv-questions">
            <summary>{question}<ChevronDown size={17} aria-hidden /></summary>
            <div>
              <p>{answer}</p>
              <Path locale={locale} className="mv-under" href={href}>{label} ↗</Path>
              {href === '/examples' && <Path locale={locale} className="mv-under" href="/ai-video-prompt-generator"
                data-analytics-event="cta_click" data-analytics-cta-location="home_conversation" data-analytics-cta-name="home_milo">
                {t('Write a prompt with Milo','Écrire un prompt avec Milo','Escribir un prompt con Milo')} ↗
              </Path>}
              {href === '/models/ltx-2-5-pro' && <Path locale={locale} className="mv-under" href="/ai-video-engines/ltx-2-5-fast-vs-ltx-2-5-pro">
                {t('Compare LTX 2.5 Fast and Pro','Comparer LTX 2.5 Fast et Pro','Comparar LTX 2.5 Fast y Pro')} ↗
              </Path>}
            </div>
          </details>)}
      </div>)}
      <a className="mv-credit" href="https://startupfa.me/s/maxvideoai?utm_source=maxvideoai.com" rel="noopener" target="_blank">{credit} ↗</a>
    </section>
  );
}
