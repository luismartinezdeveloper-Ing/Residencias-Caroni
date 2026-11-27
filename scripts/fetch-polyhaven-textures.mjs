#!/usr/bin/env node
/**
 * Descarga los juegos PBR 2K (color, normal OpenGL, rugosidad) de Poly Haven (licencia CC0)
 * que usa scripts/blender/caroni_studio_materials.py para el GLB del Estudio 3D.
 *
 * Uso: node scripts/fetch-polyhaven-textures.mjs [carpeta]   (por defecto assets-source/textures/polyhaven)
 * Ingeniería de Software: Ing. Luis Martinez
 */
import fs from 'node:fs';
import path from 'node:path';

const SETS = [
  'concrete_wall_008', // Concreto visto
  'teak_veneer', // Madera teca
  'rust_coarse_01', // Corten (pátina uniforme)
  'slate_floor', // Laja negra
  'marble_01', // Piedra acanalada blanca
  'concrete_floor_worn_001', // Pisos de terraza (concreto pulido)
  'leafy_grass', // Césped del jardín
];
const MAPS = { diff: 'Diffuse', nor: 'nor_gl', rough: 'Rough' };
const outDir = path.resolve(process.argv[2] ?? 'assets-source/textures/polyhaven');
const headers = { 'User-Agent': 'caroni-studio-build' };

fs.mkdirSync(outDir, { recursive: true });
for (const id of SETS) {
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`, { headers })).json();
  for (const [suffix, key] of Object.entries(MAPS)) {
    const target = path.join(outDir, `${id}_${suffix}_2k.jpg`);
    if (fs.existsSync(target)) continue;
    const url = files?.[key]?.['2k']?.jpg?.url;
    if (!url) throw new Error(`Poly Haven no ofrece ${key} 2K para ${id}`);
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
    fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()));
    console.log('✓', path.basename(target));
  }
}
console.log('Texturas listas en', outDir);

// Plantas de las jardineras (glTF 1K): helecho y arbusto bajo, instanciados por el script de Blender
const PLANT_MODELS = ['fern_02', 'shrub_sorrel_01'];
const plantsDir = path.resolve(process.argv[3] ?? 'assets-source/textures/polyhaven-models');
for (const id of PLANT_MODELS) {
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`, { headers })).json();
  const gltf = files?.gltf?.['1k']?.gltf;
  if (!gltf) throw new Error(`Poly Haven no ofrece glTF 1K para ${id}`);
  const dir = path.join(plantsDir, id);
  const entries = [[`${id}.gltf`, gltf.url], ...Object.entries(gltf.include).map(([p, v]) => [p, v.url])];
  for (const [rel, url] of entries) {
    const target = path.join(dir, rel);
    if (fs.existsSync(target)) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
    fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()));
    console.log('✓', path.relative(plantsDir, target));
  }
}
console.log('Plantas listas en', plantsDir);
