import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { CinematicArrow } from './ModelCinematicMarks';

type Props = {
  title: string;
  eyebrow: string;
  body: string;
  facts?: string;
  film: ReactNode;
  filmId?: string;
  credit: ReactNode;
  caption?: string;
  action: { href: string; label: string };
  prompt?: ReactNode;
  children?: ReactNode;
};

/** The Create composition shared by the cinematic model pages. */
export function ModelCinematicCreateLayout({ title, eyebrow, body, facts, film, filmId, credit, caption, action, prompt, children }: Props) {
  return <article id="proof-create" className="cinema-workflow-proof cinema-workflow-proof--create" aria-labelledby="cinema-create">
    <div className="cinema-wrap">
      <div className="cinema-create-editorial">
        <header className="cinema-create-heading">
          <p className="cinema-eyebrow">{eyebrow}</p>
          <h2 id="cinema-create">{title}</h2>
        </header>
        <figure id={filmId} className="cinema-create-visual">
          {film}
          <figcaption><span>{credit}</span>{caption ? <p>{caption}</p> : null}</figcaption>
        </figure>
        <div className="cinema-create-description">
          <p className="cinema-workflow-intro">{body}</p>
          {facts ? <p className="cinema-create-facts">{facts}</p> : null}
        </div>
        <div className="cinema-create-actions">
          <Link href={action.href} prefetch={false} className="cinema-button" data-analytics-event="cta_click" data-analytics-cta-name="open_workspace"
            data-analytics-cta-location="model_workflow" data-analytics-target-family="workspace">{action.label}<CinematicArrow disc /></Link>
          {prompt}
        </div>
      </div>
      {children}
    </div>
  </article>;
}
