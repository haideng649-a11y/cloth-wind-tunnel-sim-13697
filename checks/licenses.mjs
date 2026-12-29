#!/usr/bin/env node
/**
 * E05 — Provenance & License Traceability Check (Read-Only)
 * Verifies every tracked deliverable file (outside evidence/ and audit/index.json)
 * is registered in LICENSES.md with explicit origin and training/derivative grant.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const licensesMd = fs.readFileSync(path.join(ROOT, 'LICENSES.md'), 'utf8');

function walk(dir, relBase = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '__pycache__' || entry.name === '.DS_Store') continue;
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, rel));
    } else {
      out.push(rel);
    }
  }
  return out.sort();
}

const files = walk(ROOT);
const unregistered = [];
for (const rel of files) {
  if (!licensesMd.includes(`\`${rel}\``)) {
    unregistered.push(rel);
  }
}

const hasTrainingGrant = /AI 模型训练与评测/.test(licensesMd) && /改写加工/.test(licensesMd);
const hasMitOrCc0 = /MIT/.test(licensesMd) && /CC0-1\.0/.test(licensesMd);

const passed = unregistered.length === 0 && hasTrainingGrant && hasMitOrCc0;
console.log(JSON.stringify({
  check: 'E05_licenses',
  status: passed ? 'PASS' : 'FAIL',
  checked_files: files.length,
  unregistered,
  has_training_and_derivative_grant: hasTrainingGrant,
  has_spdx_licenses: hasMitOrCc0
}, null, 2));

process.exit(passed ? 0 : 1);
