Visual 30% + Functional 35% + Quantitative 35% = 100% | Hard pass line requires 100% mandatory binary PASS on all Critical gates + >= 90/100 overall.

Each Yes earns the entire row weight. Any failed clause or missing evidence means No and zero points. All F and Q rows are Critical. Each V earns 6 points, each F 3.5 and each Q 5. Use the selectors in brief/requirements_map.json. Run browser tests offline from file:// at 1440×900 CSS px, DPR 1, 100% zoom unless specified. Pause for captures. Transform canvas geometry back to 880×540 logical pixels. All listed bounds are inclusive unless explicitly strict.

## Visual

| ID | Method and evidence | Yes iff all conditions hold |
|---|---|---|
| V01 | manual-screenshot `evidence/screenshots/V01.png` | Reset curtain. Viewport lies left of controls with 0 px overlap. Mesh spans (150,76) to (510,292) within 2 logical px per corner and has 20 by 12 cells. |
| V02 | manual-screenshot `evidence/screenshots/V02.png` | Nominal curtain with center pinned, shaded view. Seven outlined pin markers centered within 3 px of their nodes, at least 3 rightward arrows within 5° of horizontal, and at least two cloth interior shades differing by ≥5 RGB levels in one channel. |
| V03 | manual-screenshot `evidence/screenshots/V03.png` | After 120 nominal steps with default sphere, center (430,265), radius 52 and floor y=500 each within 2 logical px. Energy and strain traces each span ≥20 CSS px horizontally with numeric readouts and zero clipped digits. |
| V04 | manual-screenshot `evidence/screenshots/V04.png` | Full page at 390×844. Viewport and controls each fit within 390 px, with 0 px panel overlap, 0 cropped controls and canvas aspect ratio within 1% of 880/540. |
| V05 | manual-screenshot `evidence/screenshots/V05.png` | Gust heatmap with keyboard focus. Legend contains all five palette stops in order within ±5 per RGB channel at solid samples, endpoint labels 0% and 5%, and visible focus outline ≥1 CSS px. |

## Functional

| ID | Method | Yes iff all conditions hold |
|---|---|---|
| F01 | browser-e2e + auto-script | Switch both ways. Exactly 273 particles, 512 structural, 480 diagonal and 478 two-hop links with rest lengths 18, 18√2 and 36 px ±0.001. Curtain pins only top columns 0,4,8,12,16,20 and flag pins only left rows 0,3,6,9,12. |
| F02 | browser-e2e + auto-script | Speed 0–18, angle −45 to 45, gravity 0–18 reach both limits, gust toggles both ways. Four presets match wind.json within 0.001, arrows rotate within 5° and length changes with speed. Trace a triangle force calculation and verify relative wind dot local normal within 1e-6 on two different orientations. |
| F03 | browser-e2e | Drag free corner and interior node by 30 px with mouse and touch, each follows within 3 px while held and releases. Toggle pin on each, verify ≤0.1 px movement over 30 windy steps and marker removal on unpin. |
| F04 | browser-e2e | Select silk, cotton and canvas. Each updates material specs to materials.json within half the last displayed unit and appears in the next exported sample. |
| F05 | browser-e2e + auto-script | Toggle sphere on/off, drag center 40 px within 2 px and reach radii 28 and 96. Verify 36 px bucket indexing and sphere bounding-box bucket query. |
| F06 | browser-e2e | On a paused deformed mesh switch shaded → strain → shaded. At least 100 cloth pixels change, legend appears only for strain, and restored cloth pixels match exactly. |
| F07 | browser-e2e | Play advances counter and both traces, pause holds for 1 s, step adds exactly one, CSV download contains that many records, reset clears count and samples. Iteration slider accepts 4,16,24 and updates solver setting exactly. |
| F08 | browser-e2e + auto-script | Offline load and exercise F01–F07 with zero network attempts, external dependencies, console errors or uncaught exceptions. Verify physics, scene, renderer and app modules separately implement integration, presets, drawing and events, with comments explaining force projection and stability limits. |
| F09 | browser-e2e | Tab reaches every enabled control with visible focus. Space toggles play, period advances one, R resets, arrows adjust speed/angle. System reduce and UI reduction each stop decorative motion and allow static stepping or reduced updates. At 390×844 all touch targets ≥44×44 CSS px, text contrast ≥4.5:1 and labeled series use palette.json colors. |
| F10 | auto-script | Reconcile file inventory with LICENSES.md, SOURCES.md and THIRD_PARTY_NOTICES.md. Every asset and code file has original or synthetic provenance and MIT or CC0-1.0 coverage for training, evaluation and adaptation. Zero unlicensed files, personal data, credentials or host paths. |

## Quantitative

Run `node checks/metrics.mjs` with seed 13697, curtain, gravity 9.81, 16 iterations, sphere off and 600 steps at 1/120 s unless specified. Use wind.json profiles. Require finite measurements. For REQ-17 regenerate both baselines in a disposable checkout with scripts/generate_baseline.mjs and require identical coordinates and hashes for Q01 and Q06 respectively. For REQ-18 require structure, coverage, metrics, licenses, independence, mutants and browser_e2e checks to exit zero for release. Require 6/6 witnessed kills, excluding exceptions.

| ID | Method | Yes iff all conditions hold |
|---|---|---|
| Q01 | auto-script | Calm cotton static drape particle coordinate error vs inputs/reference.csv / rubric/baseline_hashes.json <= 2.0 px. Compare maximum Euclidean xyz error over 273 indexed particles and final xy tip error against CSV step 600 separately. |
| Q02 | auto-script | Calm 600-step total mechanical energy monotonic decay within explicit small discrete tolerance (endE < startE and max single-step rise <= 0.6 J / 0.01% of startE, no upward drift over 50-step rolling windows). Apply both rise caps. Each sliding 50-step mean may rebound ≤0.06 J above its running minimum (reference rebound 0.058185 J). Successive nonoverlapping 50-step means may rise by at most 0.000001 J for CSV rounding. |
| Q03 | auto-script | Constraint max structural strain <= 5.0% across silk/cotton/canvas in calm, nominal tunnel, and gusty crosswind (AND pedagogical contrast: iterations=4 shows higher strain than iterations=16). Check all 512 edges every step using absolute length error divided by 18 and reported peak, reject NaN. Compare calm cotton peaks for contrast. |
| Q04 | auto-script | Under identical nominal 10 m/s wind (curtain), material tip displacement ordering matches stiffness/mass ordering: silk > cotton > canvas. Use step 600 right-bottom tip displacement in px. |
| Q05 | auto-script | Exported CSV data row count strictly equals simulation step count (rows === steps, valid header + 14 numeric/string columns). At 0,1,37,600 require exact reference header, consecutive 1..N steps, cotton material and 13 finite numeric fields per row. |
| Q06 | auto-script | Deterministic reset: reset + re-run produces identical state hash & CSV SHA256. Check calm and gusty cotton, empty history at reset and timestamps within 0.51 µs of step/120. Verify seeded Mulberry32 reset and bounded fixed-step accumulator in module audit. |
| Q07 | auto-script | Sphere & floor collision zero penetration + spatial hash candidate pruning (< total particles). Over 240 steps require xy distance ≥52 from (430,265), y≤498 with 1e-8 px roundoff, integer candidates 0–272 with positive peak, and a separate unpinned drop reaching y≥497.99 without penetration. |
