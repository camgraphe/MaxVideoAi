import {
  Activity, AppWindow, AudioLines, Bell, BookOpenText, Bot, ChartNoAxesCombined, CircleDollarSign,
  Clapperboard, FileDown, FileText, GalleryHorizontalEnd, Grid2X2, House, Images, Layers3, LayoutDashboard,
  Megaphone, PlugZap, ReceiptText, Route, Scale, SearchCheck, ShieldCheck, Smartphone, Users,
} from 'lucide-react';

const icons = {
  dashboard: LayoutDashboard, insights: ChartNoAxesCombined, engines: Layers3, mcp: Bot, assistant: AudioLines,
  plugin: PlugZap, mobile: Smartphone, users: Users, transactions: ReceiptText, jobs: Clapperboard, routing: Route,
  playlists: Images, examples: GalleryHorizontalEnd, moderation: SearchCheck, blog: BookOpenText, homepage: House,
  seo: FileText, settings: Grid2X2, costs: CircleDollarSign, audit: Activity, bell: Bell, legal: Scale,
  shield: ShieldCheck, marketing: Megaphone, consents: FileDown,
};
export function AdminToolIcon({ name, size = 17 }: { name: string; size?: number }) {
  const Icon = icons[name as keyof typeof icons] ?? AppWindow;
  return <Icon size={size} strokeWidth={1.7} aria-hidden="true"/>;
}
