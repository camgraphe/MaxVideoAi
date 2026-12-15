import Image from 'next/image';
import { BUILTIN_STARTER_MEDIA, type StarterMediaSurface } from '@/lib/starter-media';

/** Mirror the public reader's fallback, without putting bundled samples into the editable list. */
export function StarterDefaults({ surface }: { surface: StarterMediaSurface }) {
  return <section className="ad-starter-bundled" aria-label="Exemples intégrés à l’application">
    {BUILTIN_STARTER_MEDIA[surface].map(item => <figure key={item.id}>
      {surface === 'image' ? <Image unoptimized width={180} height={180} src={item.src} alt={item.title}/>
        : <audio aria-label={item.title} preload="none" controls src={item.src}/>}
      <figcaption>{item.title}</figcaption>
    </figure>)}
  </section>;
}
