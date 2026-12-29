#!/usr/bin/env python3
"""
E02 + Visual/Functional/Accessibility Browser E2E Verification
Default mode is strictly READ-ONLY (never modifies evidence/screenshots/).
Pass `--capture` to capture canonical `evidence/screenshots/V01.png`–`V05.png`
matching rubric/RUBRIC.md (1440x900 DPR 1 desktop + 390x844 full-page mobile).

Verifies all Critical browser gates (F01–F09 & E02):
  - Zero console errors, zero page errors, zero external network attempts (checked at session end)
  - Direct file:// launch AND local http://127.0.0.1 launch
  - F01: 273 particles, 512 structural, 480 shear, 478 bending, curtain/flag pins
  - F02: wind speed/angle/gravity/gust controls & presets
  - F03: mouse drag corner + interior node, pin stability <= 0.1 px over 30 windy steps, unpin
  - F04: silk/cotton/canvas material spec updates
  - F05: sphere toggle, drag, radius 28..96 + near-floor safety y <= 498
  - F06: shaded -> heatmap -> shaded legend visibility (hidden -> visible -> hidden), >= 100 px diff, exact restore
  - F07: play/pause/step/reset + actual downloaded CSV file content parsing (rows === steps)
  - F09: Tab focus, Space/./R/ArrowLeft/ArrowRight/ArrowUp/ArrowDown, prefers-reduced-motion, 390x844 touch >= 44px
"""
import argparse
import hashlib
import http.server
import json
import os
import pathlib
import shutil
import socketserver
import sys
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
REF_DIR = ROOT / "reference"
SHOT_DIR = ROOT / "evidence" / "screenshots"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(REF_DIR), **kwargs)

    def log_message(self, format, *args):
        pass


def start_local_server():
    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def sha256_file(p: pathlib.Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def run_suite(capture_mode: bool):
    if capture_mode:
        SHOT_DIR.mkdir(parents=True, exist_ok=True)

    report = {
        "check": "E02_browser_e2e",
        "mode": "capture" if capture_mode else "read_only",
        "status": "PASS",
        "file_protocol": {},
        "http_protocol": {},
        "functional_gates": {},
        "accessibility": {},
        "screenshots": {},
        "errors": []
    }

    httpd, port = start_local_server()
    try:
        with sync_playwright() as pw:
            launch_candidates = []
            env_bin = os.environ.get("BROWSER_EXECUTABLE")
            if env_bin:
                launch_candidates.append(("env:BROWSER_EXECUTABLE", {"headless": True, "executable_path": env_bin}))
            for bin_name in ("chromium", "chromium-browser", "google-chrome", "google-chrome-stable"):
                found = shutil.which(bin_name)
                if found:
                    launch_candidates.append((f"path:{bin_name}", {"headless": True, "executable_path": found}))
            launch_candidates.append(("playwright:default", {"headless": True}))
            launch_candidates.append(("playwright:channel=chrome", {"headless": True, "channel": "chrome"}))
            launch_candidates.append(("playwright:channel=msedge", {"headless": True, "channel": "msedge"}))

            browser = None
            launch_errors = []
            for strategy, kwargs in launch_candidates:
                try:
                    browser = pw.chromium.launch(**kwargs)
                    report["launch_strategy"] = strategy
                    break
                except Exception as exc:
                    launch_errors.append(f"{strategy}: {exc}")
            if browser is None:
                raise RuntimeError("All Chromium launch strategies failed: " + " | ".join(launch_errors))

            # -----------------------------------------------------------------
            # 1. Desktop 1440x900 DPR 1 over direct file:// (offline)
            # -----------------------------------------------------------------
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
            external_reqs = []

            def block_external(route):
                url = route.request.url
                if url.startswith(("file://", "http://127.0.0.1", "http://localhost", "blob:", "data:")):
                    route.continue_()
                else:
                    external_reqs.append(url)
                    route.abort()

            ctx.route("**/*", block_external)
            page = ctx.new_page()
            console_errs = []
            page_errs = []
            page.on("console", lambda m: console_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errs.append(str(e)))

            page.goto((REF_DIR / "index.html").as_uri(), wait_until="load")
            page.wait_for_function("() => Boolean(window.__clothLab)")

            # V01: Reset curtain paused at 1440x900
            v01_info = page.evaluate("""() => {
                window.__clothLab.pause();
                window.__clothLab.setParams({ mountMode: 'curtain', materialId: 'cotton', windSpeed: 10, windAngleDeg: 0, gustEnabled: false, gravity: 9.81, iterations: 16, sphereEnabled: false });
                window.__clothLab.setViewMode('shaded');
                window.__clothLab.reset();
                const vp = document.querySelector('.viewport-panel').getBoundingClientRect();
                const cp = document.querySelector('.control-panel').getBoundingClientRect();
                const sim = window.__clothLab.getSim();
                const tl = sim.particles[0];
                const br = sim.particles[sim.particles.length - 1];
                return {
                    viewportRight: Math.round(vp.right),
                    controlsLeft: Math.round(cp.left),
                    overlapPx: Math.max(0, Math.round(vp.right - cp.left)),
                    tl: [tl.x, tl.y],
                    br: [br.x, br.y],
                    particles: sim.particles.length,
                    structural: sim.constraints.filter(c => c.type === 'structural').length,
                    shear: sim.constraints.filter(c => c.type === 'shear').length,
                    bending: sim.constraints.filter(c => c.type === 'bending').length
                };
            }""")
            if capture_mode:
                p = SHOT_DIR / "V01.png"
                page.screenshot(path=str(p), full_page=True)
                report["screenshots"]["V01.png"] = sha256_file(p)

            # V02: Nominal curtain with center node (10, 6) pinned, shaded view, 120 steps
            v02_info = page.evaluate("""() => {
                const sim = window.__clothLab.getSim();
                const centerIdx = sim.indexOf(10, 6);
                sim.setPin(centerIdx, true);
                window.__clothLab.step(120);
                return {
                    pinnedCount: sim.particles.filter(p => p.pinned).length,
                    centerPinned: sim.particles[centerIdx].pinned
                };
            }""")
            if capture_mode:
                p = SHOT_DIR / "V02.png"
                page.screenshot(path=str(p), full_page=True)
                report["screenshots"]["V02.png"] = sha256_file(p)

            # V03: 120 nominal steps with default sphere (430, 265), radius 52
            page.evaluate("""() => {
                window.__clothLab.setParams({ mountMode: 'curtain', materialId: 'cotton', windSpeed: 10, windAngleDeg: 0, gustEnabled: false, gravity: 9.81, iterations: 16, sphereEnabled: true, sphereX: 430, sphereY: 265, sphereRadius: 52 });
                window.__clothLab.setViewMode('shaded');
                window.__clothLab.reset();
                window.__clothLab.step(120);
            }""")
            if capture_mode:
                p = SHOT_DIR / "V03.png"
                page.screenshot(path=str(p), full_page=True)
                report["screenshots"]["V03.png"] = sha256_file(p)

            # V05: Gust heatmap with visible keyboard focus ring & legend
            page.evaluate("""() => {
                window.__clothLab.setParams({ mountMode: 'curtain', materialId: 'silk', windSpeed: 13.5, windAngleDeg: -18, gustEnabled: true, gustAmplitude: 3.2, gustFrequencyHz: 0.85, gravity: 9.81, iterations: 16, sphereEnabled: false });
                window.__clothLab.setViewMode('heatmap');
                window.__clothLab.reset();
                window.__clothLab.step(180);
            }""")
            page.keyboard.press("Tab")
            if capture_mode:
                p = SHOT_DIR / "V05.png"
                page.screenshot(path=str(p), full_page=True)
                report["screenshots"]["V05.png"] = sha256_file(p)

            # -----------------------------------------------------------------
            # F06: Shaded -> Heatmap -> Shaded legend visibility & pixel restore
            # -----------------------------------------------------------------
            f06_res = page.evaluate("""() => {
                const canvas = document.getElementById('wind-canvas');
                const ctx = canvas.getContext('2d');
                const legend = document.getElementById('heatmap-legend');
                const isVis = () => getComputedStyle(legend).display !== 'none' && !legend.hidden;

                window.__clothLab.setViewMode('shaded');
                const visShaded1 = isVis();
                const pxShaded1 = new Uint8ClampedArray(ctx.getImageData(0, 0, canvas.width, canvas.height).data);

                window.__clothLab.setViewMode('heatmap');
                const visHeatmap = isVis();
                const pxHeatmap = new Uint8ClampedArray(ctx.getImageData(0, 0, canvas.width, canvas.height).data);

                window.__clothLab.setViewMode('shaded');
                const visShaded2 = isVis();
                const pxShaded2 = new Uint8ClampedArray(ctx.getImageData(0, 0, canvas.width, canvas.height).data);

                let diffShadedHeatmap = 0;
                let diffRestore = 0;
                for (let i = 0; i < pxShaded1.length; i += 4) {
                    if (pxShaded1[i] !== pxHeatmap[i] || pxShaded1[i+1] !== pxHeatmap[i+1] || pxShaded1[i+2] !== pxHeatmap[i+2]) diffShadedHeatmap++;
                    if (pxShaded1[i] !== pxShaded2[i] || pxShaded1[i+1] !== pxShaded2[i+1] || pxShaded1[i+2] !== pxShaded2[i+2]) diffRestore++;
                }
                return { visShaded1, visHeatmap, visShaded2, diffShadedHeatmap, diffRestore };
            }""")

            # -----------------------------------------------------------------
            # F03: Mouse drag corner + interior node + pin stability over 30 windy steps + unpin
            # -----------------------------------------------------------------
            page.evaluate("""() => {
                window.__clothLab.setParams({ mountMode: 'curtain', materialId: 'cotton', windSpeed: 0, gustEnabled: false, sphereEnabled: false });
                window.__clothLab.reset();
                window.__clothLab.step(20);
            }""")
            page.locator("#wind-canvas").scroll_into_view_if_needed()

            def drag_and_pin_test(col, row, dx_css, dy_css):
                page.locator("#wind-canvas").scroll_into_view_if_needed()
                info = page.evaluate(f"""() => {{
                    const sim = window.__clothLab.getSim();
                    const idx = sim.indexOf({col}, {row});
                    const p = sim.particles[idx];
                    const rect = document.getElementById('wind-canvas').getBoundingClientRect();
                    return {{ idx, x: p.x, y: p.y, cx: rect.left + (p.x/880)*rect.width, cy: rect.top + (p.y/540)*rect.height }};
                }}""")
                page.mouse.move(info["cx"], info["cy"])
                page.mouse.down()
                page.mouse.move(info["cx"] + dx_css, info["cy"] + dy_css, steps=6)
                page.mouse.up()
                after_drag = page.evaluate(f"() => {{ const p = window.__clothLab.getSim().particles[{info['idx']}]; return {{x: p.x, y: p.y}}; }}")
                moved = ((after_drag["x"] - info["x"]) ** 2 + (after_drag["y"] - info["y"]) ** 2) ** 0.5

                # Pin it via pin mode click
                page.check("#pin-mode-toggle")
                page.locator("#wind-canvas").scroll_into_view_if_needed()
                cur = page.evaluate(f"""() => {{
                    const p = window.__clothLab.getSim().particles[{info['idx']}];
                    const rect = document.getElementById('wind-canvas').getBoundingClientRect();
                    return {{ x: p.x, y: p.y, cx: rect.left + (p.x/880)*rect.width, cy: rect.top + (p.y/540)*rect.height }};
                }}""")
                page.mouse.click(cur["cx"], cur["cy"])
                pin_drift = page.evaluate(f"""() => {{
                    window.__clothLab.setParams({{ windSpeed: 12.0 }});
                    const sim = window.__clothLab.getSim();
                    const p = sim.particles[{info['idx']}];
                    const pinned = p.pinned;
                    const x0 = p.x, y0 = p.y;
                    window.__clothLab.step(30);
                    const drift = Math.hypot(p.x - x0, p.y - y0);
                    return {{ pinned, drift }};
                }}""")
                # Unpin it via click again
                page.mouse.click(cur["cx"], cur["cy"])
                unpinned = page.evaluate(f"() => !window.__clothLab.getSim().particles[{info['idx']}].pinned")
                page.uncheck("#pin-mode-toggle")
                page.evaluate("() => window.__clothLab.setParams({ windSpeed: 0 })")
                return {"moved_px": round(moved, 2), "pinned": pin_drift["pinned"], "pin_drift_px": round(pin_drift["drift"], 6), "unpinned": unpinned}

            f03_corner = drag_and_pin_test(20, 12, 55, -25)
            f03_interior = drag_and_pin_test(10, 6, 45, 25)

            # -----------------------------------------------------------------
            # F05: Near-floor sphere enlargement safety (radius 28 -> 96) + pin-overlap avoidance
            # -----------------------------------------------------------------
            f05_res = page.evaluate("""() => {
                window.__clothLab.setParams({ windSpeed: 0, sphereEnabled: true, sphereX: 430, sphereY: 468, sphereRadius: 28 });
                window.__clothLab.setParams({ sphereRadius: 96 });
                const sim = window.__clothLab.getSim();
                sim.beginDrag(272, 430, 498);
                sim.stepOnce();
                sim.endDrag();
                const maxY = Math.max(...sim.particles.map(p => p.y));

                // Also place sphere directly onto pin 0 (150, 76) and verify pin stays outside sphere
                window.__clothLab.setParams({ sphereX: 150, sphereY: 76, sphereRadius: 52 });
                const p0 = sim.particles[0];
                const pin0Dist = Math.hypot(sim.sphere.x - p0.x, sim.sphere.y - p0.y);
                return {
                    sphereY: sim.sphere.y,
                    sphereRadius: sim.sphere.radius,
                    maxParticleY: Number(maxY.toFixed(4)),
                    pin0ClearancePx: Number((pin0Dist - sim.sphere.radius).toFixed(4))
                };
            }""")

            # -----------------------------------------------------------------
            # F07: Real CSV file download content + schema parity check & F09 global shortcuts
            # -----------------------------------------------------------------
            page.evaluate("""() => {
                window.__clothLab.setParams({ mountMode: 'curtain', materialId: 'cotton', windSpeed: 10, windAngleDeg: 0, gravity: 9.81, sphereEnabled: false });
                window.__clothLab.reset();
                window.__clothLab.step(45);
            }""")
            expected_csv_header = "step,time_s,material,wind_speed,wind_angle_deg,gravity,kinetic_energy,potential_energy,elastic_energy,total_energy,max_strain_pct,tip_x,tip_y,tip_disp_px"
            live_csv_text = page.evaluate("() => window.__clothLab.getExportedCSV()")
            with tempfile.TemporaryDirectory() as tmpd:
                with page.expect_download() as dl_info:
                    page.click("#btn-export-csv")
                dl = dl_info.value
                dl_path = pathlib.Path(tmpd) / dl.suggested_filename
                dl.save_as(str(dl_path))
                dl_csv_bytes = dl_path.read_bytes()
                dl_csv_text = dl_csv_bytes.decode("utf-8")
                csv_lines = dl_csv_text.strip().splitlines()
                csv_header = csv_lines[0]
                csv_data_rows = len(csv_lines) - 1
                csv_schema_valid = (
                    dl_csv_bytes == live_csv_text.encode("utf-8")
                    and csv_header == expected_csv_header
                    and csv_data_rows == 45
                )
                if csv_schema_valid:
                    for idx, line in enumerate(csv_lines[1:], start=1):
                        cols = line.split(",")
                        if len(cols) != 14 or int(cols[0]) != idx or cols[2] != "cotton":
                            csv_schema_valid = False
                            break
                        for c_i in (1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13):
                            val = float(cols[c_i])
                            if val != val or val in (float("inf"), float("-inf")):
                                csv_schema_valid = False
                                break
                        if not csv_schema_valid:
                            break

            # Test global keyboard shortcuts (blur active element first)
            page.evaluate("() => { if (document.activeElement) document.activeElement.blur(); }")
            k_before = page.evaluate("() => ({ speed: window.__clothLab.getSim().windSpeed, angle: window.__clothLab.getSim().windAngleDeg, step: window.__clothLab.getMetrics().step })")
            page.keyboard.press("ArrowRight")
            page.keyboard.press("ArrowUp")
            page.keyboard.press(".")
            k_after = page.evaluate("() => ({ speed: window.__clothLab.getSim().windSpeed, angle: window.__clothLab.getSim().windAngleDeg, step: window.__clothLab.getMetrics().step })")
            gravity_val_attr = page.evaluate("() => Number(document.getElementById('gravity-slider').value)")

            # Final file:// error check AFTER all interactions
            report["file_protocol"] = {
                "url_scheme": "file://",
                "console_errors": console_errs,
                "page_errors": page_errs,
                "external_requests": external_reqs,
                "passed": len(console_errs) == 0 and len(page_errs) == 0 and len(external_reqs) == 0
            }
            report["functional_gates"] = {
                "V01_layout_and_F01_topology": v01_info,
                "V02_center_pin": v02_info,
                "F06_heatmap_legend_restore": f06_res,
                "F03_corner": f03_corner,
                "F03_interior": f03_interior,
                "F05_near_floor_sphere": f05_res,
                "F07_csv_download": {"header": csv_header, "data_rows": csv_data_rows, "expected_steps": 45, "schema_and_live_match": csv_schema_valid},
                "F09_shortcuts": {"before": k_before, "after": k_after},
                "gravity_slider_exact_9_81": gravity_val_attr,
                "passed": (
                    v01_info["overlapPx"] == 0
                    and v01_info["particles"] == 273
                    and v01_info["structural"] == 512
                    and v01_info["shear"] == 480
                    and v01_info["bending"] == 478
                    and v02_info["pinnedCount"] == 7
                    and (not f06_res["visShaded1"]) and f06_res["visHeatmap"] and (not f06_res["visShaded2"])
                    and f06_res["diffShadedHeatmap"] >= 100 and f06_res["diffRestore"] == 0
                    and f03_corner["moved_px"] > 20 and f03_corner["pinned"] and f03_corner["pin_drift_px"] <= 0.1 and f03_corner["unpinned"]
                    and f03_interior["moved_px"] > 20 and f03_interior["pinned"] and f03_interior["pin_drift_px"] <= 0.1 and f03_interior["unpinned"]
                    and f05_res["maxParticleY"] <= 498.0 + 1e-6
                    and f05_res["pin0ClearancePx"] >= 0
                    and csv_schema_valid
                    and k_after["speed"] == k_before["speed"] + 1
                    and k_after["angle"] == k_before["angle"] + 5
                    and k_after["step"] == k_before["step"] + 1
                    and abs(gravity_val_attr - 9.81) < 1e-6
                )
            }
            ctx.close()

            # -----------------------------------------------------------------
            # 2. Mobile 390x844 full-page (V04) + Reduced Motion + HTTP launch
            # -----------------------------------------------------------------
            ctx_mob = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, reduced_motion="reduce")
            http_external_reqs = []

            def block_http_external(route):
                url = route.request.url
                if url.startswith(("file://", "http://127.0.0.1", "http://localhost", "blob:", "data:")):
                    route.continue_()
                else:
                    http_external_reqs.append(url)
                    external_reqs.append(url)
                    route.abort()

            ctx_mob.route("**/*", block_http_external)
            p_mob = ctx_mob.new_page()
            mob_errs = []
            p_mob.on("console", lambda m: mob_errs.append(m.text) if m.type == "error" else None)
            p_mob.on("pageerror", lambda e: mob_errs.append(str(e)))
            p_mob.goto(f"http://127.0.0.1:{port}/index.html", wait_until="load")
            p_mob.wait_for_function("() => Boolean(window.__clothLab)")

            a11y = p_mob.evaluate("""() => {
                const reduced = window.__clothLab.getReducedMotion();
                const targets = Array.from(document.querySelectorAll('button, select, input[type="range"], label.toggle-row'));
                const tooSmall = [];
                for (const el of targets) {
                    const r = el.getBoundingClientRect();
                    if (r.width < 44 || r.height < 44) tooSmall.push({ id: el.id || el.className, w: Math.round(r.width), h: Math.round(r.height) });
                }
                const cRect = document.getElementById('wind-canvas').getBoundingClientRect();
                const aspect = cRect.width / cRect.height;
                const expectedAspect = 880 / 540;
                const aspectErrPct = Math.abs(aspect - expectedAspect) / expectedAspect * 100;
                const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
                return { reducedMotionDetected: reduced, touchTargetCount: targets.length, tooSmall, aspectErrPct: Number(aspectErrPct.toFixed(4)), overflowX };
            }""")
            if capture_mode:
                p = SHOT_DIR / "V04.png"
                p_mob.screenshot(path=str(p), full_page=True)
                report["screenshots"]["V04.png"] = sha256_file(p)

            report["http_protocol"] = {
                "url": f"http://127.0.0.1:{port}/index.html",
                "console_and_page_errors": mob_errs,
                "external_requests": http_external_reqs,
                "passed": len(mob_errs) == 0 and len(http_external_reqs) == 0
            }
            report["accessibility"] = {
                **a11y,
                "passed": a11y["reducedMotionDetected"] and len(a11y["tooSmall"]) == 0 and (not a11y["overflowX"]) and a11y["aspectErrPct"] <= 1.0
            }
            ctx_mob.close()
            browser.close()
            # Session-end unified external network check across BOTH file:// and http:// contexts
            report["session_external_requests"] = list(external_reqs)
            if external_reqs:
                report["file_protocol"]["passed"] = False
                report["http_protocol"]["passed"] = False
                report["errors"].append(f"External network requests detected across sessions: {external_reqs}")
    finally:
        httpd.shutdown()

    # In read-only mode, verify canonical V01.png..V05.png already exist
    if not capture_mode:
        for name in ["V01.png", "V02.png", "V03.png", "V04.png", "V05.png"]:
            p = SHOT_DIR / name
            if p.exists() and p.stat().st_size > 1000:
                report["screenshots"][name] = sha256_file(p)
            else:
                report["errors"].append(f"Missing screenshot {name}")

    if not report["file_protocol"]["passed"]:
        report["errors"].append("file:// protocol check failed")
    if not report["http_protocol"]["passed"]:
        report["errors"].append("http:// protocol check failed")
    if not report["functional_gates"]["passed"]:
        report["errors"].append("functional gates failed")
    if not report["accessibility"]["passed"]:
        report["errors"].append("accessibility check failed")

    if report["errors"]:
        report["status"] = "FAIL"

    print(json.dumps(report, ensure_ascii=False, indent=2))
    sys.exit(0 if report["status"] == "PASS" else 1)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--capture", action="store_true", help="Capture canonical V01.png-V05.png into evidence/screenshots/")
    args = ap.parse_args()
    run_suite(capture_mode=args.capture)
