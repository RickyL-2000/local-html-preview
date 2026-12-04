import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "demo", "assets");
fs.mkdirSync(outDir, { recursive: true });

function writeWav(filePath, sampleRate, samplesFloat) {
  const numSamples = samplesFloat.length;
  const dataBytes = numSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes);

  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); // PCM
  buf.writeUInt16LE(1, 20); // AudioFormat = PCM
  buf.writeUInt16LE(1, 22); // NumChannels = 1
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); // ByteRate
  buf.writeUInt16LE(2, 32); // BlockAlign
  buf.writeUInt16LE(16, 34); // BitsPerSample
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samplesFloat[i]));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

const sr = 16000;
const durationSec = 2.4;
const total = Math.floor(sr * durationSec);

// Variant A: Warm Cmaj9 chord pad
const chordFreqs = [261.63, 329.63, 392.0, 493.88, 587.33];
const warm = new Float32Array(total);
for (let i = 0; i < total; i++) {
  const t = i / sr;
  const attack = Math.min(1, t / 0.08);
  const release = Math.min(1, (durationSec - t) / 0.35);
  const env = attack * release * 0.65;
  let s = 0;
  for (const f of chordFreqs) {
    s += Math.sin(2 * Math.PI * f * t) / chordFreqs.length;
  }
  warm[i] = s * env;
}

// Variant B: Bright bell arpeggio over the same timeline
const arpNotes = [523.25, 659.25, 783.99, 987.77, 1174.66, 987.77, 783.99, 659.25];
const bright = new Float32Array(total);
const stepSec = durationSec / arpNotes.length;
for (let i = 0; i < total; i++) {
  const t = i / sr;
  const noteIdx = Math.min(arpNotes.length - 1, Math.floor(t / stepSec));
  const localT = t - noteIdx * stepSec;
  const f = arpNotes[noteIdx];
  const env = Math.exp(-localT * 6.5) * 0.55;
  bright[i] = (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(4 * Math.PI * f * t)) * env;
}

writeWav(path.join(outDir, "warm_chord.wav"), sr, warm);
writeWav(path.join(outDir, "bright_arp.wav"), sr, bright);
console.log("Generated synthesized demo WAV files in demo/assets/");
