import "server-only";
import { AUDIO_MIME_TYPES } from "@/lib/constants";

export async function inspectAudio(file: File): Promise<{ valid: boolean; duration: number | null }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = (start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length));
  const kind = AUDIO_MIME_TYPES[file.type.split(";")[0].toLowerCase()];
  if (bytes.length < 12) return { valid: false, duration: null };
  const signatures: Record<string, boolean> = {
    wav: text(0, 4) === "RIFF" && text(8, 4) === "WAVE",
    webm: bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3,
    ogg: text(0, 4) === "OggS",
    mp3: text(0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0),
    m4a: text(4, 4) === "ftyp",
    flac: text(0, 4) === "fLaC",
  };
  if (!signatures[kind]) return { valid: false, duration: null };
  if (kind !== "wav") return { valid: true, duration: null };

  // Verify duration for PCM/IEEE-float WAV without trusting client metadata.
  const view = new DataView(bytes.buffer);
  let byteRate = 0;
  let dataSize = 0;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const size = view.getUint32(offset + 4, true);
    if (offset + 8 + size > bytes.length) return { valid: false, duration: null };
    const tag = text(offset, 4);
    if (tag === "fmt " && size >= 16) {
      const format = view.getUint16(offset + 8, true);
      if (format === 1 || format === 3) byteRate = view.getUint32(offset + 16, true);
    }
    if (tag === "data") dataSize += size;
    offset += 8 + size + (size % 2);
  }
  return { valid: dataSize > 0, duration: byteRate ? dataSize / byteRate : null };
}
