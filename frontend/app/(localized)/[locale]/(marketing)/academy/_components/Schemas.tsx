import { serializeJsonLd } from '@/lib/seo/jsonld';

export function Schemas({ items }: { items: unknown[] }) {
  return <>{items.map((item, index) => (
    <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(item) }} />
  ))}</>;
}
