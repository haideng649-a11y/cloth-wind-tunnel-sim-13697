#!/usr/bin/env node
/**
 * E01 — Structural Completeness & Artifact Hash Manifest Check (Read-Only)
 * Verifies all 4 required B1 sections (brief, inputs, reference, rubric) plus
 * checks, scripts, evidence/audit metadata, and LICENSES.md exist and are non-empty.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const REQUIRED_FILES = [
  'README.md',
  'LICENSES.md',
  'SOURCES.md',
  'THIRD_PARTY_NOTICES.md',
  'versions.txt',
  'brief/README.md',
  'brief/round1_initial_brief.md',
  'brief/round2_change_order.md',
  'brief/round3_change_order.md',
  'brief/requirements_map.json',
  'inputs/materials.json',
  'inputs/wind.json',
  'inputs/palette.json',
  'inputs/scene.md',
  'inputs/wireframe.svg',
  'inputs/reference.csv',
  'reference/README.md',
  'reference/index.html',
  'reference/styles.css',
  'reference/js/scene.js',
  'reference/js/physics.js',
  'reference/js/renderer.js',
  'reference/js/app.js',
  'rubric/RUBRIC.md',
  'rubric/baseline_hashes.json',
  'checks/structure.mjs',
  'checks/coverage.mjs',
  'checks/metrics.mjs',
  'checks/licenses.mjs',
  'checks/independence.mjs',
  'checks/mutants.mjs',
  'checks/browser_e2e.py',
  'scripts/generate_baseline.mjs',
  'scripts/freeze_audit_index.mjs',
  'scripts/run_all_checks.sh',
  'audit/check_compliance.py',
  'evidence/screenshots/V01.png',
  'evidence/screenshots/V02.png',
  'evidence/screenshots/V03.png',
  'evidence/screenshots/V04.png',
  'evidence/screenshots/V05.png'
];

const missing = [];
const empty = [];
const manifest = [];

for (const rel of REQUIRED_FILES) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    missing.push(rel);
    continue;
  }
  const buf = fs.readFileSync(full);
  if (buf.length === 0) {
    empty.push(rel);
    continue;
  }
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  manifest.push({ path: rel, bytes: buf.length, sha256: hash });
}

const passed = missing.length === 0 && empty.length === 0;
const result = {
  check: 'E01_structure',
  status: passed ? 'PASS' : 'FAIL',
  required_count: REQUIRED_FILES.length,
  present_count: manifest.length,
  missing,
  empty,
  manifest
};

console.log(JSON.stringify(result, null, 2));
process.exit(passed ? 0 : 1);
