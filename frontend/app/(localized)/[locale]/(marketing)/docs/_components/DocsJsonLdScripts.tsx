import type { buildMetadataUrls } from '@/lib/metadataUrls';
import { serializeJsonLd } from '@/lib/seo/jsonld';
import type { DocsContent } from '../_lib/docs-index-data';
import {
  buildDocsBreadcrumbJsonLd,
  buildDocsCollectionJsonLd,
} from '../_lib/docs-index-jsonld';

type DocsMetadataUrls = ReturnType<typeof buildMetadataUrls>;

type DocsJsonLdScriptsProps = {
  content: DocsContent;
  dateModified?: string;
  metadataUrls: DocsMetadataUrls;
  site: string;
  toc: Record<string, string | undefined>;
};

export function DocsJsonLdScripts({ content, dateModified, metadataUrls, site, toc }: DocsJsonLdScriptsProps) {
  const schemas = [
    buildDocsCollectionJsonLd({ content, dateModified, metadataUrls, site, toc }),
    buildDocsBreadcrumbJsonLd({ content, metadataUrls, site, toc }),
  ];

  return (
    <>
      {schemas.map((schema, index) => (
        <script
          key={index}
          type="application/ld+json"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
        />
      ))}
    </>
  );
}
