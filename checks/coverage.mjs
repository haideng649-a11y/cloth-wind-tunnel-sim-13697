#!/usr/bin/env node
/**
 * E03 — Requirement Traceability & Input-Data Parity Check (Read-Only)
 * Verifies:
 *   1. Every REQ-01..REQ-18 in brief/requirements_map.json maps to existing files,
 *      existing UI selectors in reference/index.html, and existing rubric IDs in rubric/RUBRIC.md.
 *   2. Inline data in reference/js/scene.js matches inputs/materials.json, inputs/wind.json,
 *      and inputs/palette.json field-for-field (zero drift).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const reqMap = JSON.parse(fs.readFileSync(path.join(ROOT, 'brief/requirements_map.json'), 'utf8'));
const indexHtml = fs.readFileSync(path.join(ROOT, 'reference/index.html'), 'utf8');
const rubricMd = fs.readFileSync(path.join(ROOT, 'rubric/RUBRIC.md'), 'utf8');
const briefText = [
  fs.readFileSync(path.join(ROOT, 'brief/round1_initial_brief.md'), 'utf8'),
  fs.readFileSync(path.join(ROOT, 'brief/round2_change_order.md'), 'utf8'),
  fs.readFileSync(path.join(ROOT, 'brief/round3_change_order.md'), 'utf8')
].join('\n');

const errors = [];
let covered = 0;

for (const req of reqMap.requirements) {
  let reqOk = true;
  if (!briefText.includes(req.id)) {
    errors.push(`${req.id}: not documented in brief/round*.md`);
    reqOk = false;
  }
  for (const f of req.implementation_files) {
    if (!fs.existsSync(path.join(ROOT, f))) {
      errors.push(`${req.id}: missing implementation file ${f}`);
      reqOk = false;
    }
  }
  for (const sel of req.ui_selectors) {
    if (sel.startsWith('#')) {
      const id = sel.slice(1);
      if (!indexHtml.includes(`id="${id}"`)) {
        errors.push(`${req.id}: selector ${sel} not found in reference/index.html`);
        reqOk = false;
      }
    } else if (sel.startsWith('.')) {
      const cls = sel.slice(1);
      if (!indexHtml.includes(cls)) {
        errors.push(`${req.id}: class ${sel} not found in reference/index.html`);
        reqOk = false;
      }
    }
  }
  for (const rid of req.rubric_ids) {
    if (!rubricMd.includes(rid)) {
      errors.push(`${req.id}: rubric ID ${rid} not found in rubric/RUBRIC.md`);
      reqOk = false;
    }
  }
  if (reqOk) covered++;
}

// Parity check between inputs/*.json and reference/js/scene.js
const Scene = require(path.join(ROOT, 'reference/js/scene.js'));
const materialsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'inputs/materials.json'), 'utf8'));
const windJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'inputs/wind.json'), 'utf8'));
const paletteJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'inputs/palette.json'), 'utf8'));

const matParity = JSON.stringify(Scene.MATERIALS) === JSON.stringify(materialsJson.materials);
const windParity = JSON.stringify(Scene.WIND_PROFILES) === JSON.stringify(windJson.profiles);
const palParity = JSON.stringify(Scene.PALETTE) === JSON.stringify({
  ui: paletteJson.ui,
  curves: paletteJson.curves,
  strain_heatmap_stops: paletteJson.strain_heatmap_stops
});

if (!matParity) errors.push('Parity mismatch: inputs/materials.json !== reference/js/scene.js MATERIALS');
if (!windParity) errors.push('Parity mismatch: inputs/wind.json !== reference/js/scene.js WIND_PROFILES');
if (!palParity) errors.push('Parity mismatch: inputs/palette.json !== reference/js/scene.js PALETTE');

const total = reqMap.requirements.length;
const coveragePct = Number(((covered / total) * 100).toFixed(2));
const passed = errors.length === 0 && covered === total;

console.log(JSON.stringify({
  check: 'E03_coverage',
  status: passed ? 'PASS' : 'FAIL',
  requirements_total: total,
  requirements_covered: covered,
  coverage_pct: coveragePct,
  parity: { materials: matParity, wind: windParity, palette: palParity },
  errors
}, null, 2));

process.exit(passed ? 0 : 1);
