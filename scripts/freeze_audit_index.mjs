#!/usr/bin/env node
/**
 * Freezes audit/index.json with exact byte sizes and SHA256 digests for all
 * deliverables, verification logs, and V01.png-V05.png visual evidence.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function walk(dir, relBase = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '__pycache__' || entry.name === '.DS_Store') continue;
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (rel === 'audit/index.json') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, rel));
    else out.push(rel);
  }
  return out.sort();
}

const files = walk(ROOT).map((rel) => {
  const buf = fs.readFileSync(path.join(ROOT, rel));
  return {
    path: rel,
    bytes: buf.length,
    sha256: crypto.createHash('sha256').update(buf).digest('hex')
  };
});

const indexObj = {
  schema_version: '1.0.0',
  order_id: 13697,
  scenario: 'B1 Visual Coding · 物理与工程仿真 · 布料模拟 · 专家',
  total_files: files.length,
  verification_commands: [
    'node checks/structure.mjs',
    'node scripts/generate_baseline.mjs --check',
    'node checks/coverage.mjs',
    'node checks/metrics.mjs',
    'node checks/licenses.mjs',
    'node checks/independence.mjs',
    'node checks/mutants.mjs',
    'python3 checks/browser_e2e.py',
    'python3 audit/check_compliance.py'
  ],
  files
};

const outPath = path.join(ROOT, 'audit/index.json');
fs.writeFileSync(outPath, JSON.stringify(indexObj, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ status: 'FROZEN', out: 'audit/index.json', total_files: files.length }, null, 2));
