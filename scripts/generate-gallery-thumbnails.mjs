#!/usr/bin/env node
/**
 * Genera las miniaturas de la galería (360 px de ancho, .jpg + .webp) junto a cada render,
 * con el sufijo `-thumb`. La tira de miniaturas las usa en lugar de los renders de 2400 px.
 *
 * Uso: npm run thumbs            (solo crea las que faltan o están desactualizadas)
 *      npm run thumbs -- --force (las regenera todas)
 *
 * Requiere ffmpeg en el PATH.
 * Residencias Caroní · Ingeniería de Software: Ing. Luis Martinez
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const GALLERY_DATA = path.join(ROOT, 'src', 'data', 'galleryData.ts');
const THUMB_WIDTH = 360;
const force = process.argv.includes('--force');

const source = fs.readFileSync(GALLERY_DATA, 'utf8');
const images = [...new Set([...source.matchAll(/image:\s*'([^'?]+)(?:\?[^']*)?'/g)].map((m) => m[1]))];

const toThumb = (image) => image.replace(/\.(jpe?g|png)$/i, '-thumb.jpg');
const isStale = (src, out) => force || !fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(src).mtimeMs;

let created = 0;
let skipped = 0;
const missing = [];

for (const image of images) {
  if (!/\.(jpe?g|png)$/i.test(image)) continue;
  const src = path.join(PUBLIC_DIR, image);
  if (!fs.existsSync(src)) {
    missing.push(image);
    continue;
  }
  const jpg = path.join(PUBLIC_DIR, toThumb(image));
  const webp = jpg.replace(/\.jpg$/, '.webp');
  if (!isStale(src, jpg) && !isStale(src, webp)) {
    skipped += 1;
    continue;
  }
  const scale = `scale='min(${THUMB_WIDTH},iw)':-2:flags=lanczos`;
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', src, '-vf', scale, '-q:v', '4', jpg]);
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', src, '-vf', scale, '-quality', '72', '-compression_level', '6', webp]);
  created += 1;
}

console.log(`Miniaturas: ${created} generadas, ${skipped} al día.`);
if (missing.length > 0) {
  console.error(`Renders no encontrados:\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
