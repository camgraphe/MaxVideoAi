import type { AUDIO_ELEVEN_VOICES } from '@/lib/audio-eleven-voices';
import styles from './audio-voice-catalog.module.css';

type VoiceName = typeof AUDIO_ELEVEN_VOICES[number]['name'];
/** Original fictional characters, never photographs or identity claims about voice actors. */
const tiles: Record<VoiceName,number> = {
  Brian: 0, Alice: 1, Chris: 2, Matilda: 3, Bill: 4, Jessica: 5,
  Callum: 6, Charlie: 7, Daniel: 8, Eric: 9, George: 10, Laura: 11,
  Liam: 12, Lily: 13, River: 14, Roger: 15, Sarah: 16, Will: 17,
};
export function AudioVoicePortrait({ name, backdrop }: { name: VoiceName; backdrop?:boolean }) {
  const tile = tiles[name];
  return <span aria-hidden className={backdrop ? styles.backdrop : styles.portrait}
    style={{ backgroundPosition: `${tile % 6 * 20}% ${Math.floor(tile / 6) * 50}%` }} />;
}
