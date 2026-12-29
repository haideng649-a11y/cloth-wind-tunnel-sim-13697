#!/usr/bin/env node
/**
 * E06 — Scenario Uniqueness & Full Prior-Bank SHA256 Comparison Check (Read-Only)
 * Verifies:
 *   1. Deliverable belongs strictly to B1 Visual Coding Cloth Simulation (#13697)
 *      and does not overlap sibling B1 topics (#12292, #11839, #9941).
 *   2. Zero SHA256 hash collision between ALL 51 files of #13697 and the full
 *      40-artifact prior-order deliverable SHA256 registry (#16833, #16793, #20212, #8244).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const SIBLING_B1_TOPICS = [
  {
    order_id: 12292,
    topic: 'Modular Magnetic Desk Lamp 45s Procedural Video',
    forbidden_pattern: /magnetic\s+desk\s+lamp|modular\s+lamp|desk\s+lamp\s+45s/i
  },
  {
    order_id: 11839,
    topic: 'Four Seasons Messenger Hand-Drawn SVG Animation',
    forbidden_pattern: /four\s+seasons\s+messenger|hand-drawn\s+svg\s+animation/i
  },
  {
    order_id: 9941,
    topic: 'Gear Workshop Expert Platformer Game',
    forbidden_pattern: /gear\s+workshop|platformer\s+game/i
  }
];

// Full 40-artifact unique SHA256 inventory extracted from prior submitted ClawHunt orders (#16833/#16793/#20212/#8244)
const PRIOR_DELIVERED_INVENTORY = [
  {
    "order_id": 16833,
    "domain": "B4 Industrial IoT Time-Series Migration",
    "artifact": "instruction.md",
    "sha256": "09269bbf3d6f158cb69b5857f03597faed23ed7cacd22c4828eaa7d6d0b33b7d"
  },
  {
    "order_id": 16833,
    "domain": "B4 Industrial IoT Time-Series Migration",
    "artifact": "alert_engine.py",
    "sha256": "c1c3cb23457c8e5c352cbcca5cec19121a47b27b7883ee3cc702e4df80983652"
  },
  {
    "order_id": 16833,
    "domain": "B4 Industrial IoT Time-Series Migration",
    "artifact": "api.py",
    "sha256": "a0ebef1d1e6117bea6ad117cd15c54d6bf17a0e456fa17427b97346f2d32656b"
  },
  {
    "order_id": 16833,
    "domain": "B4 Industrial IoT Time-Series Migration",
    "artifact": "backfill.py",
    "sha256": "e6840f28804af18ca4ec59956ebd381849472ea02324b855bb925f9f36be7a41"
  },
  {
    "order_id": 16833,
    "domain": "B4 Industrial IoT Time-Series Migration",
    "artifact": "db.py",
    "sha256": "ee7a7036509000a1e232a91f6c742ca156ea15f5b2ecf7e61611ef1ad583d239"
  },
  {
    "order_id": 16833,
    "domain": "B4 Industrial IoT Time-Series Migration",
    "artifact": "ingest_v1.py",
    "sha256": "df905e9302a29c56f6d68a531ab6b2182fef41d6ba849ea484a7876453427e94"
  },
  {
    "order_id": 16833,
    "domain": "B4 Industrial IoT Time-Series Migration",
    "artifact": "schema.py",
    "sha256": "fa9ae2dbe25e06bf9f31f9645900d6e8bc53a4dae1d39d15b3d18c43781df9d0"
  },
  {
    "order_id": 16833,
    "domain": "B4 Industrial IoT Time-Series Migration",
    "artifact": "seed.py",
    "sha256": "a3fe192c9c4a70299aa7ac92737b43b380198069b4d261ef45f7e61490443726"
  },
  {
    "order_id": 16833,
    "domain": "B4 Industrial IoT Time-Series Migration",
    "artifact": "storage_legacy.py",
    "sha256": "4cd1f0fdd45a2843978a31c75fd2c5c9fb8389923498cf0c001ac9a19c4bcccc"
  },
  {
    "order_id": 16833,
    "domain": "B4 Industrial IoT Time-Series Migration",
    "artifact": "env.py",
    "sha256": "3364435a4ad2f26504aa0e5249a66a201c03162a257cab96652e04dee9ebe27d"
  },
  {
    "order_id": 16793,
    "domain": "B4 E-Commerce Checkout Transaction Migration",
    "artifact": "instruction.md",
    "sha256": "570f0063a0e320dd3bdfcea6100985c9543b6d73622addf25ba94aa4cb13bfac"
  },
  {
    "order_id": 16793,
    "domain": "B4 E-Commerce Checkout Transaction Migration",
    "artifact": "api.py",
    "sha256": "dbc0f0c4be991f0f31bf5b66c4962df3c44e4a7c66f48088515625ca74be99f5"
  },
  {
    "order_id": 16793,
    "domain": "B4 E-Commerce Checkout Transaction Migration",
    "artifact": "cutover.py",
    "sha256": "e0d823f4ba8c33d0b5faf0762860990e4ae9adc39be7db40088a85c69f95f77e"
  },
  {
    "order_id": 16793,
    "domain": "B4 E-Commerce Checkout Transaction Migration",
    "artifact": "db.py",
    "sha256": "5ca68fa212a79ae49531add1b88678649db312e04c3bb9e30c0648de91ac97d5"
  },
  {
    "order_id": 16793,
    "domain": "B4 E-Commerce Checkout Transaction Migration",
    "artifact": "event_dispatcher.py",
    "sha256": "7670237530620709e27470e911344562d1ac981725efd0634e3dde931e83e59d"
  },
  {
    "order_id": 16793,
    "domain": "B4 E-Commerce Checkout Transaction Migration",
    "artifact": "expansion.py",
    "sha256": "aa22b434be386f3d291d000e4336a7d171d34bf8c649c7a6753e53b9746e812a"
  },
  {
    "order_id": 16793,
    "domain": "B4 E-Commerce Checkout Transaction Migration",
    "artifact": "history.py",
    "sha256": "1cc0cd245a86fe40b317cfa9c3756cd706b894b8c9c4f91d4545766473a40029"
  },
  {
    "order_id": 16793,
    "domain": "B4 E-Commerce Checkout Transaction Migration",
    "artifact": "inventory_ledger.py",
    "sha256": "1dd39a0f24e78751fc96fb3db5652fa575f996f19f9066cb268b8423effa1cae"
  },
  {
    "order_id": 16793,
    "domain": "B4 E-Commerce Checkout Transaction Migration",
    "artifact": "migrate_backfill.py",
    "sha256": "16800332beffd0ff9f7097b9ccbec6e60e222d4594de365ac8ab4209cc03dfb5"
  },
  {
    "order_id": 16793,
    "domain": "B4 E-Commerce Checkout Transaction Migration",
    "artifact": "order_service.py",
    "sha256": "86ed0c8ecc0995ec91d11c2fb295700f12343971c957cea4b7c3165a85bcaa09"
  },
  {
    "order_id": 20212,
    "domain": "B5 Flutter List Performance Optimization",
    "artifact": "README.md",
    "sha256": "000f6a520c1bea38e45cddc8cf192109b21f422c9f8a75cad8464a02e34db856"
  },
  {
    "order_id": 20212,
    "domain": "B5 Flutter List Performance Optimization",
    "artifact": "TASK.md",
    "sha256": "4d72fa09c9ee4ca37a82c54c52a20349b82decf7820c4c488b94c26176bab641"
  },
  {
    "order_id": 20212,
    "domain": "B5 Flutter List Performance Optimization",
    "artifact": "docker-compose.yaml",
    "sha256": "1d9a7b4b868e878c22821c3d42e3cb3c9cff854209ddcccb16524bf6e3917fc0"
  },
  {
    "order_id": 20212,
    "domain": "B5 Flutter List Performance Optimization",
    "artifact": "lib/main.dart",
    "sha256": "442bf7e169584fde02ada125f1b540c00f22fceb1cea2aa8c21b653d0b515333"
  },
  {
    "order_id": 20212,
    "domain": "B5 Flutter List Performance Optimization",
    "artifact": "report.py",
    "sha256": "8108a578e8352cf302327db335799dc2c05fd9ff4e41117c96e77266927ce6e4"
  },
  {
    "order_id": 20212,
    "domain": "B5 Flutter List Performance Optimization",
    "artifact": "run_verifier.sh",
    "sha256": "c3f58d27e7de4ced5f86d7749ce7a3337ad89b5c0db1682122cdd2e72d48aa07"
  },
  {
    "order_id": 20212,
    "domain": "B5 Flutter List Performance Optimization",
    "artifact": "contracts_test.dart",
    "sha256": "461947b7a60c11f504fadf7d4bfc85fffe5b66330f5886d50a85f26859b232d4"
  },
  {
    "order_id": 20212,
    "domain": "B5 Flutter List Performance Optimization",
    "artifact": "fixture.dart",
    "sha256": "54c6efb886de5e1f7851da675f22394698640aaa759ad6b1a6feca5e9c5ad876"
  },
  {
    "order_id": 20212,
    "domain": "B5 Flutter List Performance Optimization",
    "artifact": "performance_test.dart",
    "sha256": "b701e7bee5c3761ae6218fcc2b2683069a4d2007151957daff4b679650f6b131"
  },
  {
    "order_id": 20212,
    "domain": "B5 Flutter List Performance Optimization",
    "artifact": "ui_test.dart",
    "sha256": "a44c90c546c0bb154611c6db0ddcdd140c0bc3caad1dc016f6094c3b451d1e3d"
  },
  {
    "order_id": 8244,
    "domain": "B4 TSDB Ingest Capacity Engineering",
    "artifact": "README.md",
    "sha256": "330e38ae9156f8ac13c9f5a2c14152f391e3fa2d94f6a470c230308d553dfa75"
  },
  {
    "order_id": 8244,
    "domain": "B4 TSDB Ingest Capacity Engineering",
    "artifact": "docker-compose.yaml",
    "sha256": "45a420ab59bc4edebbbb707fe7a6ac357a85ae13b6ad663d3fdbc932eb3d7902"
  },
  {
    "order_id": 8244,
    "domain": "B4 TSDB Ingest Capacity Engineering",
    "artifact": "entrypoint.sh",
    "sha256": "c311e6aeb22dd40f6fe68e0a361612eb265959ec6228d176fa4038abb01e30c1"
  },
  {
    "order_id": 8244,
    "domain": "B4 TSDB Ingest Capacity Engineering",
    "artifact": "reload-api.sh",
    "sha256": "105594b75e398b9cf2f05252ab6e8c6568e7ca4bcd1f601bc211e5b5a629e452"
  },
  {
    "order_id": 8244,
    "domain": "B4 TSDB Ingest Capacity Engineering",
    "artifact": "backpressure_guard.py",
    "sha256": "f00ea50a1778ba00505a0f94dae086032d1a72ae964712fa33ed7ad7028cfee7"
  },
  {
    "order_id": 8244,
    "domain": "B4 TSDB Ingest Capacity Engineering",
    "artifact": "wal_batcher.py",
    "sha256": "d60be8e64998263f07d37645d9deaef65534a1d74e20a72e9f45a3c52842a6f1"
  },
  {
    "order_id": 8244,
    "domain": "B4 TSDB Ingest Capacity Engineering",
    "artifact": "main.py",
    "sha256": "e6246b1360bf63b0eda03175687f3834bc8869378b88cfa31d3f5687dae22b48"
  },
  {
    "order_id": 8244,
    "domain": "B4 TSDB Ingest Capacity Engineering",
    "artifact": "models.py",
    "sha256": "6a1841c3ffa1ec9e455ad74ebb8b2492be183c5ccf8d0df59a8f952b1c1b692c"
  },
  {
    "order_id": 8244,
    "domain": "B4 TSDB Ingest Capacity Engineering",
    "artifact": "rollup_planner.py",
    "sha256": "13e074f1257fe6e33cb7584473c2245ed6e656e83df19f148a21d096faf4edc1"
  },
  {
    "order_id": 8244,
    "domain": "B4 TSDB Ingest Capacity Engineering",
    "artifact": "segment_compactor.py",
    "sha256": "954caf9c04793f30629a143b1d9a1884faeb5fe2be4622579db36c707b6f4bca"
  }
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

const priorHashSet = new Map();
const duplicatePriorHashes = [];
for (const entry of PRIOR_DELIVERED_INVENTORY) {
  if (priorHashSet.has(entry.sha256)) {
    duplicatePriorHashes.push({ entry, existing: priorHashSet.get(entry.sha256) });
  } else {
    priorHashSet.set(entry.sha256, entry);
  }
}

const allCurrentFiles = walk(ROOT);
const currentHashes = {};
const hashCollisions = [];

for (const rel of allCurrentFiles) {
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
const hasClothScenario = /布料模拟|布料风洞|ClothSimulation/.test([readme, brief1, physicsJs].join('\n'));

// Enforce strict domain mutual-exclusion against sibling B1 topics (#12292/#11839/#9941)
// across ALL non-binary tracked text files (excluding only this script & its own log which name sibling topics).
const BINARY_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.woff', '.woff2']);
const SIBLING_SCAN_EXCLUDED = new Set(['checks/independence.mjs', 'evidence/E06_independence.log']);
const siblingScannedFiles = [];
const siblingTopicHits = [];
for (const rel of allCurrentFiles) {
  if (SIBLING_SCAN_EXCLUDED.has(rel)) continue;
  if (BINARY_EXTS.has(path.extname(rel).toLowerCase())) continue;
  siblingScannedFiles.push(rel);
  const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const sib of SIBLING_B1_TOPICS) {
    const m = text.match(sib.forbidden_pattern);
    if (m) {
      siblingTopicHits.push({ file: rel, order_id: sib.order_id, topic: sib.topic, matched: m[0] });
    }
  }
}

const passed =
  hasClothScenario &&
  duplicatePriorHashes.length === 0 &&
  priorHashSet.size === PRIOR_DELIVERED_INVENTORY.length &&
  siblingTopicHits.length === 0 &&
  hashCollisions.length === 0;

console.log(JSON.stringify({
  check: 'E06_independence',
  status: passed ? 'PASS' : 'FAIL',
  order_id: 13697,
  scenario: 'B1 Visual Coding · 物理与工程仿真 · 布料模拟 · 专家',
  has_cloth_scenario: hasClothScenario,
  current_files_hashed: allCurrentFiles.length,
  prior_inventory_entries_compared: PRIOR_DELIVERED_INVENTORY.length,
  prior_inventory_unique_hashes_compared: priorHashSet.size,
  prior_inventory_duplicate_hashes: duplicatePriorHashes,
  prior_inventory_provenance: 'SHA256 digests extracted from previously submitted ClawHunt orders #16833, #16793, #20212, #8244 (10 unique deliverables per order)',
  sibling_b1_topics_checked: SIBLING_B1_TOPICS.map((x) => ({ order_id: x.order_id, topic: x.topic })),
  sibling_b1_scanned_text_files: siblingScannedFiles.length,
  sibling_b1_excluded_self_files: [...SIBLING_SCAN_EXCLUDED],
  sibling_b1_keyword_hits: siblingTopicHits,
  hash_collisions: hashCollisions,
  current_key_asset_hashes: currentHashes
}, null, 2));

process.exit(passed ? 0 : 1);
