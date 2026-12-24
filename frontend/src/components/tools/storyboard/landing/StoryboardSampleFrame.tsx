import React from 'react';
import Image from 'next/image';
import { storyboardGrid } from '@/lib/storyboard-grid';
import { storyboardSampleSheet } from '@/lib/storyboard-sample-sheet';
import styles from './storyboard-guide.module.css';

type Props = {
  index: number;
  rescue?: boolean;
  part?: 'key' | 'gate';
  alt?: string;
  sizes: string;
  live?: boolean;
};

/** Keep the public thumbnail, enlarged view and Create export on the same
 * physical cell. The optimizer only scales the whole public illustration. */
export function StoryboardSampleFrame({ index, rescue, part, alt = '', sizes, live }: Props) {
  const { width, height, src } = storyboardSampleSheet(6, false, rescue, part);
  const { rows, columns, cells } = storyboardGrid(6, false, width / height);
  const { x, y } = cells[index];
  return <span className={styles.thumb}>
    <Image src={src} alt={alt} width={width} height={height} loading={live ? 'eager' : 'lazy'} sizes={sizes}
      style={{ width: `${columns * 100}%`, height: `${rows * 100}%`,
        left: `${-x * 100}%`, top: `${-y * 100}%` }} />
  </span>;
}
