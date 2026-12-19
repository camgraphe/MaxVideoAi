import { ArrowRight, BookOpen } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { assistantGuides } from '@/lib/academy/assistant-guides';
import type { McpPublicationState } from '@/lib/mcp-publication';
import './assistant-guides.css';

const clients = { chatgpt: ['36', '37', '40'], claude: ['38', '40'], codex: ['39', '40'] };
const chapters = { setup: ['36', '39'], 'other-clients': ['38'], reference: ['37'], recover: ['40'] };
const labels = { en: 'Step-by-step guides', fr: 'Guides pas à pas', es: 'Guías paso a paso' };

type Placement = { source: 'mcp' } | { source: 'integration'; client: string } | { source: 'manual'; chapter?: string };

function selectGuideIds(placement: Placement) {
  if (placement.source === 'mcp') return null;
  if (placement.source === 'integration') {
    return Object.hasOwn(clients, placement.client) ? clients[placement.client as keyof typeof clients] : [];
  }
  return placement.chapter && Object.hasOwn(chapters, placement.chapter) ? chapters[placement.chapter as keyof typeof chapters] : [];
}

export function AssistantGuides(props: Placement & { locale: AppLocale; publication: McpPublicationState }) {
  const { locale, publication, source } = props;
  const ids = selectGuideIds(props);
  if (ids?.length === 0) return null;
  const links = assistantGuides(locale, publication).filter(item => !ids || ids.includes(item.id));
  if (!links.length) return null;
  const label = labels[locale];
  return (
    <aside className="assistant-guides" data-academy-guides={source} aria-label={label}>
      <div className={source === 'manual' ? undefined : 'container-page'}>
        <strong><BookOpen size={18} aria-hidden />{label}</strong>
        <ul>
          {links.map(item => (
            <li key={item.id}>
              <a href={item.href}>{item.question}<ArrowRight size={16} aria-hidden /></a>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
