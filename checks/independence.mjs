#!/usr/bin/env node
/**
 * E06 — Scenario Uniqueness & Prior-Asset Hash Comparison Check (Read-Only)
 * Verifies:
 *   1. Deliverable belongs strictly to B1 Visual Coding Cloth Simulation (#13697).
 *   2. Zero SHA256 hash collision between all tracked deliverables/assets of #13697
 *      and the recorded prior-order SHA256 inventory (#16833, #16793, #20212, #8244).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// Verified SHA256 inventory of prior delivered orders' key deliverables
const PRIOR_DELIVERED_INVENTORY = [
  { order_id: 16833, domain: 'B4 Industrial IoT Time-Series Migration', artifact: 'instruction.md', sha256: '09269bbf3d6f158cb69b5857f03597faed23ed7cacd22c4828eaa7d6d0b33b7d' },
  { order_id: 16833, domain: 'B4 Industrial IoT Time-Series Migration', artifact: 'alert_engine.py', sha256: 'c1c3cb23457c8e5c352cbcca5cec19121a47b27b7883ee3cc702e4df80983652' },
  { order_id: 16793, domain: 'B4 E-Commerce Checkout Transaction Migration', artifact: 'instruction.md', sha256: '570f0063a0e320dd3bdfcea6100985c9543b6d73622addf25ba94aa4cb13bfac' },
  { order_id: 16793, domain: 'B4 E-Commerce Checkout Transaction Migration', artifact: 'app/__init__.py', sha256: 'de87f80b83dca2b2c43a65578d626f130d17eeff51496d89f7127f49cc1d6e03' },
  { order_id: 20212, domain: 'B5 Flutter List Performance Optimization', artifact: 'README.md', sha256: '000f6a520c1bea38e45cddc8cf192109b21f422c9f8a75cad8464a02e34db856' },
  { order_id: 8244, domain: 'B4 TSDB Ingest Capacity Engineering', artifact: 'README.md', sha256: '330e38ae9156f8ac13c9f5a2c14152f391e3fa2d94f6a470c230308d553dfa75' }
];

function walk(dir, relBase = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '__pycache__' || entry.name === '.DS_Store') continue;
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, rel));
    else out.push(rel);
  }
  return out.sort();
}

const priorHashSet = new Map(PRIOR_DELIVERED_INVENTORY.map((x) => [x.sha256, x]));
const currentHashes = {};
const hashCollisions = [];

for (const rel of walk(ROOT)) {
  const digest = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');
  if (['inputs/materials.json', 'inputs/wind.json', 'inputs/wireframe.svg', 'inputs/reference.csv', 'reference/js/physics.js', 'README.md'].includes(rel)) {
    currentHashes[rel] = digest;
  }
  if (priorHashSet.has(digest)) {
    hashCollisions.push({ file: rel, matched_prior: priorHashSet.get(digest) });
  }
}

const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const brief1 = fs.readFileSync(path.join(ROOT, 'brief/round1_initial_brief.md'), 'utf8');
const physicsJs = fs.readFileSync(path.join(ROOT, 'reference/js/physics.js'), 'utf8');
const hasClothScenario = /布料模拟|布料风洞|ClothSimulation/.test(readme + brief1 + physicsJs);

const passed = hasClothScenario && hashCollisions.length === 0;
console.log(JSON.stringify({
  check: 'E06_independence',
  status: passed ? 'PASS' : 'FAIL',
  order_id: 13697,
  scenario: 'B1 Visual Coding · 物理与工程仿真 · 布料模拟 · 专家',
  has_cloth_scenario: hasClothScenario,
  prior_inventory_hashes_compared: PRIOR_DELIVERED_INVENTORY.length,
  hash_collisions: hashCollisions,
  current_key_asset_hashes: currentHashes
}, null, 2));

process.exit(passed ? 0 : 1);
