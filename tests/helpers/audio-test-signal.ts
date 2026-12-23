/** A 2 s stereo PCM WAV. A tone only in the right channel occupies the middle second. */
export function audioTestSignal() {
  const hz = 16000;
  const bytes = Buffer.alloc(44 + 2 * hz * 4);
  bytes.write('RIFF');
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(hz, 24);
  bytes.writeUInt32LE(hz * 4, 28);
  bytes.writeUInt16LE(4, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  for (let frame = hz / 2; frame < hz * 1.5; frame++) {
    bytes.writeInt16LE(Math.round(6000 * Math.sin(frame * Math.PI / 20)), 46 + frame * 4);
  }
  return bytes;
}
