#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

CAPTURE_FLAG=""
if [[ "${1:-}" == "--capture" ]]; then
  CAPTURE_FLAG="--capture"
fi

mkdir -p evidence

echo "==> [E02] Offline Headless Browser E2E (${CAPTURE_FLAG:-read-only})"
python3 checks/browser_e2e.py ${CAPTURE_FLAG} | tee evidence/E02_browser_e2e.log

echo "==> [E01] Structure Check"
node checks/structure.mjs | tee evidence/E01_structure.log

echo "==> [Baseline Parity] Re-generate & Verify Baselines"
node scripts/generate_baseline.mjs --check | tee evidence/baseline_parity.log

echo "==> [E03] Requirement Coverage & Input Parity Check"
node checks/coverage.mjs | tee evidence/E03_coverage.log

echo "==> [E04] Quantitative Physics Metrics Check"
node checks/metrics.mjs | tee evidence/E04_metrics.log

echo "==> [E05] License & Provenance Check"
node checks/licenses.mjs | tee evidence/E05_licenses.log

echo "==> [E06] Scenario Independence Check"
node checks/independence.mjs | tee evidence/E06_independence.log

echo "==> [Mutants] 6-Fault Adversarial Verifier Kill Check"
node checks/mutants.mjs | tee evidence/mutants.log

echo "==> [Compliance] Zero PII / Secret / Host-Path / External-URL Scan"
python3 audit/check_compliance.py | tee evidence/compliance.log

echo "==> ALL CHECKS PASSED!"
