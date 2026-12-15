import { ReportRows } from '@/components/admin/reports/ReportSummary';
import { configuredWanPurchaseCanary } from '@/server/video-providers/router';
import { klingV4VideoRouterEnabled } from '@/server/video-providers/videorouter/kling-v4';
import { minimaxH3VideoRouterEnabled } from '@/server/video-providers/videorouter/minimax-h3';
import { h3MaxSandBaseEnabled } from '@/server/video-providers/videorouter/minimax-h3-max';
import { WanReplay } from './WanReplay';

const pilotLabels = {
  'alibaba-fal': 'Alibaba, puis Fal si activé',
  'with-videorouter': 'BotSmart et Alibaba au coût éligible le plus bas',
  'with-apimart': 'APIMart avec relais possibles sur les fournisseurs installés',
  shadow: 'Simulation de prix uniquement',
};

export function RoutingSettings({requested}:{requested:boolean}) {
  return <>
    <ReportRows title="Règles actives" rows={[
      ['Wan Standard',pilotLabels[configuredWanPurchaseCanary('wan-3') ?? 'shadow']],
      ['Wan Prime',pilotLabels[configuredWanPurchaseCanary('wan-3-prime') ?? 'shadow']],
      ['Kling V4',klingV4VideoRouterEnabled()?'SandBase si moins cher, puis Fal sous le plafond':'Fal direct'],
      ['MiniMax H3',minimaxH3VideoRouterEnabled()?'WaveSpeed si moins cher, puis Fal sous le plafond':'Fal direct'],
      ['MiniMax H3 Max',h3MaxSandBaseEnabled()?'SandBase sur références image Balanced éligibles, puis Fal sous le plafond':'Fal direct'],
    ]} description="Lecture seule. Les scénarios de la carte ne modifient pas les règles actives."/>
    <WanReplay requested={requested}/>
  </>;
}
