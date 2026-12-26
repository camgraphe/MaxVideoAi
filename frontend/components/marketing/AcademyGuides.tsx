import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { academyLessons, lessonPoster } from '@/lib/academy/catalog';
import { academyCopy } from '@/lib/academy/copy';
import { articleGuides } from '@/lib/academy/reading';

const routes = {
  comparison: ['02', '03'],
  gallery: ['12', '17', '16'],
  docs: ['12', '35', '48'],
  account: ['41', '42', '43'],
};
const headings = {
  en: { article: 'Try it step by step', comparison: 'Before you generate', gallery: 'Make a shot of your own', docs: 'Create a video', account: 'Wallet and credits' },
  fr: { article: 'À vous de jouer', comparison: 'Avant de lancer votre vidéo', gallery: 'Créer votre propre plan', docs: 'Créer une vidéo', account: 'Portefeuille et crédits' },
  es: { article: 'Prueba paso a paso', comparison: 'Antes de generar tu video', gallery: 'Crea tu propio plano', docs: 'Crear un video', account: 'Saldo y créditos' },
};

type Props = { locale: AppLocale } & (
  | { source: 'article'; slug: string }
  | { source: 'gallery'; family?: string | null }
  | { source: 'comparison'; models?: Array<string | null | undefined> }
  | { source: 'docs' | 'account' }
);

const galleries = new Map([
  ['happywan', ['12', '16', '24']],
  ['magi', ['11', '13', '14']],
  ['seedance', ['10', '15', '17']],
]);

function suggestedGuides(props: Props) {
  if (props.source === 'article') {
    return Object.hasOwn(articleGuides, props.slug)
      ? articleGuides[props.slug as keyof typeof articleGuides] : null;
  }
  if (props.source === 'gallery') return galleries.get(props.family?.toLowerCase() ?? '') ?? routes.gallery;
  if (props.source === 'comparison' && props.models?.includes('happywan')) {
    if (props.models.includes('magi-2')) return ['02', '13', '35'];
    if (props.models.includes('wan-3')) return ['13', '17', '18'];
    if (props.models.includes('happywan-prime')) return ['24', '16', '18'];
  }
  return routes[props.source];
}

// This is server-rendered. A gate on a tool or connector also removes the associated links.
export function AcademyGuides(props: Props) {
  const { locale, source } = props;
  const ids = suggestedGuides(props);
  if (!ids) return null;
  const available = academyLessons(locale);
  const items = ids.flatMap(id => available.find(lesson => lesson.id === id) ?? []);
  if (!items.length) return null;
  const docs = source === 'docs' || source === 'account';
  return (
    <section
      className="mx-auto w-full max-w-5xl border-y border-hairline py-5 [.editorial-blog-page_&]:w-auto"
      data-academy-guides={source}
    >
      <div className={docs ? 'space-y-3' : 'flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3'}>
        <div>
          <Link className="text-sm font-medium text-brand hover:underline" currentLocale={locale} prefetch={false} href="/academy">
            {academyCopy[locale].guideName}
          </Link>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-text-primary">{headings[locale][source]}</h2>
        </div>
        <ul className={docs ? 'w-full' : 'min-w-0 flex-1 basis-[310px] md:max-w-[58%]'}>
          {items.map(item => (
            <li key={item.id} className="border-b border-hairline last:border-0">
              <Link className="group flex min-h-12 items-center gap-3 py-2 text-sm font-medium text-text-primary hover:text-brand"
                href={{ pathname: '/academy/[slug]', params: { slug: item.slug } }} currentLocale={locale} prefetch={false}>
                <Image src={lessonPoster(item.id)} width={80} height={45} alt="" aria-hidden="true"
                  className="aspect-video w-16 shrink-0 rounded-md object-cover sm:w-20" />
                <span className="min-w-0 flex-1">{item.shortTitle ?? item.title}</span>
                <ArrowRight size={16} className="shrink-0 text-brand" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
