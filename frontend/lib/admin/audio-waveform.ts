// The audio player remains independent of this optional, bounded visualisation.
export const maxWaveformBytes = 12 * 1024 * 1024;
export const maxWaveformSeconds = 300;

export async function waveformBytes(response:Response, signal:AbortSignal) {
  if (!response.ok || !response.body || Number(response.headers.get('Content-Length'))>maxWaveformBytes) {
    await response.body?.cancel();
    throw new Error('waveform unavailable');
  }
  const reader=response.body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  try {
    while (true) {
      signal.throwIfAborted();
      const {value,done}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>maxWaveformBytes) {
        await reader.cancel();
        throw new Error('audio too large');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  if(!size) throw new Error('empty audio');
  const bytes=new Uint8Array(size);
  let offset=0;
  for (const chunk of chunks) {
    bytes.set(chunk,offset);
    offset+=chunk.byteLength;
  }
  return bytes.buffer;
}

// Combine the strongest channel in each time slice. Opposite stereo phases must not cancel out.
export function waveformPeaks(channels:Float32Array[], slices=160) {
  const count=channels[0]?.length??0;
  if (!count || slices<1 || slices>1024 || !Number.isInteger(slices)) return [];
  const peaks:number[]=[];
  let max=0;
  for(let i=0;i<slices;i++) {
    const start=Math.floor(count*i/slices);
    const end=Math.max(start+1,Math.floor(count*(i+1)/slices));
    let peak=0;
    for(const channel of channels) {
      for(let j=start;j<end;j++) {
        const value=Math.abs(channel[j]);
        if(Number.isFinite(value) && value>peak) peak=value;
      }
    }
    peaks.push(peak);
    max=Math.max(max,peak);
  }
  return peaks.map(value=>max>0?Math.round(Math.sqrt(value/max)*100):0);
}
