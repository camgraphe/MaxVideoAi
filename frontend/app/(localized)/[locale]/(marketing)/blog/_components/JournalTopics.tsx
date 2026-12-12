import Image from 'next/image';
import { Link } from '@/i18n/navigation';

const topics = [
  { href: '/tools/character-builder', image: '/assets/tools/catalogue/workshop-character-builder.webp' },
  { href: '/tools', image: '/assets/tools/catalogue/workshop-angle.webp' },
  { href: '/ai-video-engines', image: '/assets/model-examples/magi-2/vesper-market-v2.webp' },
] as const;

export function JournalTopics({ cards }: { cards: readonly { title: string; body: string }[] }) {
  return (
    <ul className="container-page journal-topics">
      {topics.map(({ href, image }, index) => {
        const card = cards[index];
        if (!card) return null;
        return (
          <li key={href}>
            <Link href={href} prefetch={false}>
              <span><Image src={image} alt="" aria-hidden="true" width={148} height={148} sizes="74px" /></span>
              <div><strong>{card.title}</strong><p>{card.body}</p></div>
              <span aria-hidden>↗</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
