'use client';

import { useEffect, useRef, useState } from 'react';
import { buildOptimizedPosterUrl } from '@/lib/media-helpers';
import { Link } from '@/i18n/navigation';
import Image from 'next/image';
import { ChevronFirst, ChevronLast, Pause, Play, RotateCcw, X } from 'lucide-react';
import { usePublicVideoControls } from '@/components/media/usePublicVideoControls';
import './reference-comparison.css';

const fps = 24;
const last = 320;
const cuts = [98, 209];
const names = ['source', 'modify'];
const heading = ['Original edit', 'HappyWan Modify'];
const caption = ['3 shots · AI-generated', '1 video + 1 image'];
const media = '/assets/reference-study/';
const posters = names.map(name => {
  const src = media + name + '.jpg';
  return buildOptimizedPosterUrl(src, { width: 1200, quality: 80 }) ?? src;
});
const clamp = (n: number) => Math.min(last, Math.max(0, Math.round(n)));
const frameAt = (v: HTMLVideoElement) => clamp(Math.floor(v.currentTime * fps + 0.0001));
const atFrame = (n: number) => (n + 0.2) / fps;

export function ReferenceComparison() {
  const block = useRef<HTMLDivElement>(null);
  const reference = useRef<HTMLDialogElement>(null);
  const original = usePublicVideoControls(media + 'source.mp4', 'comparison', 'original', block);
  const modified = usePublicVideoControls(media + 'modify.mp4', 'comparison', 'original', block);
  const pair = [original, modified];
  const [frame, setFrame] = useState(0);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [showRef, setShowRef] = useState(false);
  const playing = useRef(false);
  const position = useRef(0);
  const failed = original.terminalError || modified.terminalError;

  const [showPosters, setShowPosters] = useState(false);
  useEffect(() => {
    const node = block.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setShowPosters(true);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setShowPosters(true);
        observer.disconnect();
      }
    }, { rootMargin: '350px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  function moveTo(n: number) {
    const next = clamp(n);
    position.current = next;
    playing.current = false;
    setRunning(false);
    setFrame(next);
    setStarted(true);
    for (const player of pair) {
      player.pause();
      const video = player.videoRef.current;
      if (!video) continue;
      if (video.readyState >= 1) video.currentTime = atFrame(next);
      else if (video.preload === 'none') {
        video.preload = 'auto';
        video.load();
      }
    }
  }

  function flip() {
    if (playing.current) {
      const current = original.videoRef.current;
      moveTo(current ? frameAt(current) : position.current);
      return;
    }
    const start = position.current === last ? 0 : position.current;
    position.current = start;
    setFrame(start);
    playing.current = true;
    setStarted(true);
    setRunning(true);
    for (const player of pair) {
      const video = player.videoRef.current;
      player.setMuted(true);
      if (video && video.readyState >= 1) video.currentTime = atFrame(start);
      player.togglePlayback();
    }
  }

  useEffect(() => {
    if (!running) return;
    const a = original.videoRef.current;
    const b = modified.videoRef.current;
    if (!a || !b) return;
    let id = 0;
    const tick = () => {
      if (!playing.current) return;
      if (a.ended || b.ended) { moveTo(last); return; }
      const n = frameAt(a);
      if (n !== position.current) { setFrame(n); position.current = n; }
      if (!a.seeking && !b.seeking && a.readyState >= 2 && b.readyState >= 2 && Math.abs(a.currentTime - b.currentTime) > 1 / fps) {
        b.currentTime = a.currentTime;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
    // Only the two stable media refs and the current position drive the playback loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  useEffect(() => {
    if (running && (!original.isPlaying || !modified.isPlaying || failed)) {
      moveTo(original.videoRef.current?.ended || modified.videoRef.current?.ended ? last : position.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, original.isPlaying, modified.isPlaying, failed]);

  return (
    <section className="ref-study" id="keep-the-edit" aria-labelledby="keep-the-edit-title">
      <h2 id="keep-the-edit-title">Can you change the setting and keep your edit?</h2>
      <p className="ref-intro">Upload your edit as one file to <Link prefetch={false} href="/models/happywan#capability-modify">HappyWan Modify</Link>. Add <button type="button" className="ref-inline" onClick={() => {
        if (playing.current) flip();
        setShowRef(true);
        reference.current?.showModal();
      }}>one location board</button><noscript><a href={media + 'locations.webp'}>one location board</a></noscript> and ask the model to keep your cuts and the timing of each gesture.</p>
      <noscript><style>{'.ref-study button.ref-film, .ref-study .ref-strip, .ref-study .ref-intro button { display: none; }'}</style></noscript>
      <div ref={block} className="ref-pair">
        {pair.map((player, index) => (
          <figure key={names[index]}>
            <figcaption><strong>{heading[index]}</strong><span>{caption[index]}</span></figcaption>
            <button type="button" tabIndex={-1} aria-label={(running ? 'Pause' : 'Play') + ' both videos from ' + heading[index]} className="ref-film" onClick={flip}>
              <video ref={player.videoRef} src={media + names[index] + '.mp4'} preload="none" muted playsInline
                poster={showPosters ? posters[index] : undefined} aria-label={heading[index]} {...player.events}
                onLoadedMetadata={event => {
                  player.events.onLoadedMetadata(event);
                  if (!playing.current || position.current > 0) event.currentTarget.currentTime = atFrame(position.current);
                }} />
            </button>
            <noscript>
              <video className="ref-film" src={media + names[index] + '.mp4'} poster={posters[index]}
                controls preload="none" muted playsInline aria-label={heading[index]} />
            </noscript>
          </figure>
        ))}
      </div>
      <div className="ref-strip">
        <button type="button" className="ref-go" onClick={flip}>
          {running ? <Pause size={15} fill="currentColor" /> : frame === last ? <RotateCcw size={16}/> : <Play size={14} fill="currentColor"/>}
          {running ? 'Pause' : frame === last ? 'Replay' : 'Play both'}
        </button>
        <div className="ref-clock">
          <div className="ref-track" aria-hidden="true">
            <i style={{width: frame / last * 100 + '%'}}/>
            {cuts.map(n => <b key={n} style={{left: n / last * 100 + '%'}}/>)}
          </div>
          <input type="range" min="0" max={last} step="1" value={frame} onChange={event => moveTo(+event.currentTarget.value)}
            aria-label="Seek both videos" aria-valuetext={'Frame ' + frame + ' of ' + last}/>
        </div>
        <output aria-live="off">{started ? 'Frame ' + frame : '13.4 s'} <span>· 24 fps</span></output>
        <div className="ref-nav" role="group" aria-label="Inspect the two cuts">
          {cuts.map((n, i) => <button key={n} type="button" aria-pressed={frame === n && !running} onClick={() => moveTo(n)} title={'Frame ' + n + ' · ' + (n/fps).toFixed(2) + ' s'}>Cut {i+1}</button>)}
          <button type="button" disabled={frame===0 && started} aria-label="Previous frame" title="Previous frame" onClick={() => moveTo((started ? frame : cuts[0])-1)}><ChevronFirst size={17}/></button>
          <button type="button" disabled={frame===last} aria-label="Next frame" title="Next frame" onClick={() => moveTo((started ? frame : cuts[0])+1)}><ChevronLast size={17}/></button>
        </div>
      </div>
      {failed && <p role="alert">One clip couldn’t load. <button className="ref-inline" onClick={flip} type="button">Retry playback</button></p>}
      <p className="ref-result"><strong>Both cuts line up at frames 98 and 209.</strong> The reveal in the second shot came early. If a reaction feels off, check when the new subject appears before you move the cut.</p>
      <dialog ref={reference} className="ref-location" aria-labelledby="ref-loc-title" onClick={e=>{if(e.target===e.currentTarget)reference.current?.close();}}>
        <div><header><h3 id="ref-loc-title">One location image for three shots</h3><button type="button" onClick={()=>reference.current?.close()} aria-label="Close location reference"><X size={20}/></button></header>
        {showRef && <Image width={1672} height={941} unoptimized src={media + 'locations.webp'} alt="The three outdoor locations in the single image supplied to HappyWan Modify." />}</div>
      </dialog>
    </section>
  );
}
