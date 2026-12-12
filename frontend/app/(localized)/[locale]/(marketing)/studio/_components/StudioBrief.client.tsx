'use client';

import Image from 'next/image';
import { useState } from 'react';
import { CopyPromptButton } from '@/components/CopyPromptButton';
import type { illustratedBrief } from '../_lib/illustrated-brief';
import styles from './studio-marketing.module.css';

type Brief = ReturnType<typeof illustratedBrief>;

export function StudioBrief({ brief }: { brief: Brief }) {
  const [selected, setSelected] = useState(2);
  const current = brief.frames[selected];

  return (
    <figure className={styles.board}>
      <div className={styles.stage}>
        <Image
          src={current.url}
          alt={current.alt}
          width={current.width}
          height={current.height}
          sizes="(min-width: 1348px) 700px, (min-width: 761px) 52vw, 94vw"
          priority={selected === 2}
          loading={selected === 2 ? undefined : 'eager'}
        />
        <span>{brief.label}</span>
      </div>
      <div className={styles.frames} role="group" aria-label={brief.group}>
        {brief.frames.map((frame, index) => (
          <button
            key={frame.url}
            type="button"
            onClick={() => setSelected(index)}
            aria-pressed={selected === index}
          >
            <Image src={frame.url} alt="" aria-hidden="true" width={56} height={36} sizes="56px" />
            <span>{frame.name}</span>
          </button>
        ))}
      </div>
      <figcaption className={styles.direction}>
        <p>{brief.prompt}</p>
        <CopyPromptButton prompt={brief.prompt} copyLabel={brief.copy} copiedLabel={brief.copied} />
      </figcaption>
    </figure>
  );
}
