'use client';

import { useEffect, useState, type RefObject } from 'react';
import { maxWaveformSeconds, waveformBytes, waveformPeaks } from '@/lib/admin/audio-waveform';

function canSeek(player:HTMLAudioElement) {
  return player.seekable.length>0 && player.seekable.end(player.seekable.length-1)>0;
}

async function measure(url:string,signal:AbortSignal,needsLocal:boolean) {
  // No admin token is forwarded to an external media host.
  const response=await fetch(url,{signal,credentials:'same-origin',referrerPolicy:'no-referrer'});
  const bytes=await waveformBytes(response,signal);
  signal.throwIfAborted();
  // Some signed links can play but do not support HTTP ranges. Reuse these bytes
  // only on explicit seek. decodeAudioData detaches the original ArrayBuffer.
  const mime=response.headers.get('content-type')?.split(';')[0]??'';
  const fallback=needsLocal ? new Blob([bytes],{type:/^audio\/[\w.+-]+$/i.test(mime)?mime:'application/octet-stream'}) : null;
  const context=new OfflineAudioContext(1,1,12000);
  const buffer=await context.decodeAudioData(bytes);
  signal.throwIfAborted();
  if (buffer.duration>maxWaveformSeconds || buffer.numberOfChannels>8) throw new Error('unsupported audio');
  return {fallback,values:waveformPeaks(Array.from({length:buffer.numberOfChannels},(_,index)=>buffer.getChannelData(index)))};
}

function time(seconds:number) {
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')+','+Math.floor(seconds*10)%10;
}

type Props = { player:RefObject<HTMLAudioElement|null>; url:string; seekLocal:(blob:Blob,time:number)=>void };
export function ReviewWaveform({player,url,seekLocal}:Props) {
  const [wave,setWave]=useState<Awaited<ReturnType<typeof measure>>|null>(null);
  const values=wave?.values;
  const [duration,setDuration]=useState(0);
  const [position,setPosition]=useState(0);
  const [message,setMessage]=useState('Analyse de la piste…');
  useEffect(()=>{
    const audio=player.current;
    if(!audio) return;
    const controller=new AbortController();
    const update=()=>setPosition(audio.currentTime);
    const load=()=>{
      if (!Number.isFinite(audio.duration) || audio.duration<=0 || audio.duration>maxWaveformSeconds) {
        setMessage('Forme d’onde réservée aux pistes de 5 minutes maximum.');
        return;
      }
      setDuration(audio.duration);
      update();
      if(typeof OfflineAudioContext==='undefined') {
        setMessage('Ce navigateur ne prend pas en charge la forme d’onde.');
        return;
      }
      void measure(url,controller.signal,!canSeek(audio)).then(result=>{
        if(!controller.signal.aborted) setWave(result);
      }).catch(()=>{
        if(!controller.signal.aborted) setMessage('Forme d’onde indisponible. Le lecteur reste accessible.');
      });
    };
    if(audio.readyState>=1) load();
    else {
      audio.addEventListener('loadedmetadata',load,{once:true});
      if(audio.preload==='none') audio.preload='metadata';
    }
    audio.addEventListener('timeupdate',update);
    audio.addEventListener('seeked',update);
    return ()=>{
      controller.abort();
      audio.removeEventListener('timeupdate',update);
      audio.removeEventListener('seeked',update);
      audio.removeEventListener('loadedmetadata',load);
    };
  },[player,url]);

  if(!values?.length || !duration) return <p className="qa-audio-message" role="status">{message}</p>;
  const progress=Math.min(position/duration,1);
  return <div className="qa-wave">
    <div className="qa-wave-track">
      <svg viewBox="0 0 640 100" preserveAspectRatio="none" aria-hidden="true">
        {values.map((peak,i)=><rect key={i} x={i*4} width="2.8" y={50-peak/2} height={Math.max(1,peak)}
          fill={i<progress*values.length?'#92d7cf':'#8095ad'} rx="1"/>)}
        <line x1={progress*640} x2={progress*640} y1="0" y2="100" stroke="#fff" strokeWidth="2"/>
      </svg>
      <input type="range" min="0" max={duration} value={Math.min(duration,position)}
        step={duration < 20 ? .1 : .5} aria-label="Se déplacer dans la forme d’onde"
        aria-valuetext={time(position)+' sur '+time(duration)}
        onChange={event=>{
          const next=event.currentTarget.valueAsNumber;
          if(!player.current || !Number.isFinite(next)) return;
          if(wave?.fallback && !canSeek(player.current)) seekLocal(wave.fallback,next);
          else player.current.currentTime=next;
          setPosition(next);
        }}/>
    </div>
    <div aria-hidden="true"><span>{time(position)}</span><span>{time(duration)}</span></div>
  </div>;
}
