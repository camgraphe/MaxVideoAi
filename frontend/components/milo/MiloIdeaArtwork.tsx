import type { IdeaId } from '@/lib/studio/conversation-ideas';
import css from './milo-idea-art.module.css';

// One photograph for each prompt in the conversation, the public page and the guest draft.
const artwork: Record<IdeaId, string> = {
  animate: '0% 0%', ugc: '50% 0%', photos: '100% 0%',
  modify: '0% 33.3333%', site: '50% 33.3333%', sound: '100% 33.3333%',
  prompt: '0% 66.6667%', references: '50% 66.6667%', estimate: '100% 66.6667%',
  image: '0% 100%', board: '50% 100%', idea: '100% 100%',
  youtube: '0% 50%', music: '50% 50%', series: '100% 50%',
  retouch: '0% 33.3333%', concept: '50% 33.3333%',
};

export function MiloIdeaArtwork({id, className}: {id: IdeaId; className?: string}) {
  return <span aria-hidden="true" className={className ? `${css.art} ${className}` : css.art}
    data-more-ideas={id === 'youtube' || id === 'music' || id === 'series' || undefined}
    style={{ backgroundPosition: artwork[id] }} />;
}
