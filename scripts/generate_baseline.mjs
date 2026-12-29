#!/usr/bin/env node
/**
 * Reproducible baseline generator for Cloth Wind-Tunnel Simulation Lab (#13697).
 * Generates:
 *   1. inputs/reference.csv         — 600-step calm drape trajectory & final coordinate table
 *   2. rubric/baseline_hashes.json  — deterministic state hashes, calm coordinates, and quantitative baselines
 *
 * Reviewers can re-run `node scripts/generate_baseline.mjs --check` to verify exact reproducibility
 * without trusting pre-recorded files.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { ClothSimulation } = require(path.join(ROOT, 'reference/js/physics.js'));

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function buildBaselines() {
  // 1. Calm no-wind 600-step baseline (curtain, cotton, windSpeed=0)
  const calmSim = new ClothSimulation({
    mountMode: 'curtain',
    materialId: 'cotton',
    windProfile: 'calm'
  });
  let prevE = calmSim.lastMetrics.total_energy;
  let maxSingleStepRise = 0;
  let calmMaxStrain = 0;
  for (let i = 0; i < 600; i++) {
    const m = calmSim.stepOnce();
    const diff = m.total_energy - prevE;
    if (diff > maxSingleStepRise) maxSingleStepRise = diff;
    if (m.max_strain_pct > calmMaxStrain) calmMaxStrain = m.max_strain_pct;
    prevE = m.total_energy;
  }
  const calmCsv = calmSim.exportCSV();
  const calmCoords = calmSim.getParticleCoordinates();
  const calmHash = calmSim.getStateHash();

  // 2. Nominal wind 600-step comparison across Silk / Cotton / Canvas
  const materialBench = {};
  for (const mat of ['silk', 'cotton', 'canvas']) {
    const s = new ClothSimulation({
      mountMode: 'curtain',
      materialId: mat,
      windProfile: 'tunnel_nominal'
    });
    let maxStrain = 0;
    let avgLast300Tip = 0;
    for (let i = 0; i < 600; i++) {
      const m = s.stepOnce();
      if (m.max_strain_pct > maxStrain) maxStrain = m.max_strain_pct;
      if (i >= 300) avgLast300Tip += m.tip_disp_px;
    }
    materialBench[mat] = {
      state_hash_600: s.getStateHash(),
      max_strain_pct: Number(maxStrain.toFixed(4)),
      end_tip_disp_px: s.lastMetrics.tip_disp_px,
      avg_last_300_tip_disp_px: Number((avgLast300Tip / 300).toFixed(4))
    };
  }

  // 3. Gusty crosswind 600-step stress check (flag & curtain)
  const gustBench = {};
  for (const mountMode of ['curtain', 'flag']) {
    gustBench[mountMode] = {};
    for (const mat of ['silk', 'cotton', 'canvas']) {
      const s = new ClothSimulation({
        mountMode,
        materialId: mat,
        windProfile: 'gusty_crosswind'
      });
      let maxStrain = 0;
      for (let i = 0; i < 600; i++) {
        const m = s.stepOnce();
        if (m.max_strain_pct > maxStrain) maxStrain = m.max_strain_pct;
      }
      gustBench[mountMode][mat] = {
        state_hash_600: s.getStateHash(),
        max_strain_pct: Number(maxStrain.toFixed(4))
      };
    }
  }

  const baselineJson = {
    schema_version: '1.0.0',
    generator: 'scripts/generate_baseline.mjs',
    seed: 13697,
    fixed_dt: 1 / 120,
    steps: 600,
    calm_curtain_cotton: {
      state_hash_600: calmHash,
      csv_sha256: sha256(calmCsv),
      csv_data_rows: 600,
      start_total_energy: calmSim.history[0].total_energy,
      end_total_energy: calmSim.history[599].total_energy,
      max_single_step_rise_j: Number(maxSingleStepRise.toFixed(6)),
      max_strain_pct: Number(calmMaxStrain.toFixed(4)),
      final_particles: calmCoords
    },
    nominal_wind_curtain_600: materialBench,
    gusty_crosswind_600: gustBench
  };

  return {
    calmCsv,
    baselineText: JSON.stringify(baselineJson, null, 2) + '\n',
    baselineJson
  };
}

const checkOnly = process.argv.includes('--check');
const { calmCsv, baselineText, baselineJson } = buildBaselines();
const csvPath = path.join(ROOT, 'inputs/reference.csv');
const jsonPath = path.join(ROOT, 'rubric/baseline_hashes.json');

if (checkOnly) {
  const existingCsv = fs.readFileSync(csvPath, 'utf8');
  const existingJson = fs.readFileSync(jsonPath, 'utf8');
  const okCsv = sha256(existingCsv) === sha256(calmCsv);
  const okJson = sha256(existingJson) === sha256(baselineText);
  console.log(JSON.stringify({ mode: 'check', csv_match: okCsv, json_match: okJson, calm_hash: baselineJson.calm_curtain_cotton.state_hash_600 }, null, 2));
  process.exit(okCsv && okJson ? 0 : 1);
} else {
  fs.mkdirSync(path.dirname(csvPath), { recursive: true });
  fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
  fs.writeFileSync(csvPath, calmCsv, 'utf8');
  fs.writeFileSync(jsonPath, baselineText, 'utf8');
  console.log(JSON.stringify({
    mode: 'generate',
    reference_csv_sha256: sha256(calmCsv),
    baseline_json_sha256: sha256(baselineText),
    calm_summary: {
      state_hash_600: baselineJson.calm_curtain_cotton.state_hash_600,
      start_E: baselineJson.calm_curtain_cotton.start_total_energy,
      end_E: baselineJson.calm_curtain_cotton.end_total_energy,
      max_single_step_rise_j: baselineJson.calm_curtain_cotton.max_single_step_rise_j,
      max_strain_pct: baselineJson.calm_curtain_cotton.max_strain_pct
    },
    nominal_wind_curtain_600: baselineJson.nominal_wind_curtain_600,
    gusty_crosswind_600: baselineJson.gusty_crosswind_600
  }, null, 2));
}
