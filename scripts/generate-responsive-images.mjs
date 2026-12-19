// Uso: node scripts/generate-responsive-images.mjs (requiere ffmpeg y ffprobe).
// Residencias Caroní · Ingeniería de Software: Ing. Luis Martinez
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const images = new Set();
for (const file of ['src/data/galleryData.ts', 'src/components/sections/InteractiveElevationViewer.tsx']) {
  for (const [, image] of readFileSync(file, 'utf8').matchAll(/image:\s*'([^'?]+)(?:\?[^']*)?'/g)) {
    images.add(image);
  }
}

const widths = {};
for (const image of [...images].sort()) {
  const original = 'public' + image.replace(/\.jpe?g$/i, '.webp');
  const width = Number(execFileSync('ffprobe', [
    '-v', 'error', '-show_entries', 'stream=width', '-of', 'csv=p=0', original,
  ]));
  if (!width) throw new Error(original);
  const variants = [640, 1280].filter((size) => size < width);
  for (const size of variants) {
    execFileSync('ffmpeg', [
      '-nostdin', '-v', 'error', '-y', '-i', 'public' + image,
      '-vf', `scale=${size}:-2:flags=lanczos`, '-quality', '80',
      original.replace(/\.webp$/, `-${size}.webp`),
    ]);
  }
  widths[image] = [...variants, width];
}
writeFileSync('src/data/imageWidths.json', JSON.stringify(widths, null, 2) + '\n');
