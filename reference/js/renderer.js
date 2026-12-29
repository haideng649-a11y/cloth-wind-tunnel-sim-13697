/* ============================================================================
 * renderer.js — Pure Canvas 2D Renderer for Wind-Tunnel Viewport & Telemetry
 * Decoupled from physics integration; supports Shaded & Strain Heatmap modes,
 * airflow vector field, pin highlights, collision sphere, floor & dual charts.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./scene.js'));
  } else {
    root.ClothLabRenderer = factory(root.ClothLabScene);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Scene) {
  'use strict';

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  }

  function lerpColor(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    const k = Math.max(0, Math.min(1, t));
    const r = Math.round(a[0] + (b[0] - a[0]) * k);
    const g = Math.round(a[1] + (b[1] - a[1]) * k);
    const bl = Math.round(a[2] + (b[2] - a[2]) * k);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  function strainToColor(strainPct) {
    const stops = Scene.PALETTE.strain_heatmap_stops;
    if (strainPct <= stops[0].strain_pct) return stops[0].color;
    for (let i = 0; i < stops.length - 1; i++) {
      const s0 = stops[i];
      const s1 = stops[i + 1];
      if (strainPct <= s1.strain_pct) {
        const t = (strainPct - s0.strain_pct) / Math.max(1e-6, s1.strain_pct - s0.strain_pct);
        return lerpColor(s0.color, s1.color, t);
      }
    }
    return stops[stops.length - 1].color;
  }

  function shadeHex(hex, factor) {
    const rgb = hexToRgb(hex);
    const r = Math.max(0, Math.min(255, Math.round(rgb[0] * factor)));
    const g = Math.max(0, Math.min(255, Math.round(rgb[1] * factor)));
    const b = Math.max(0, Math.min(255, Math.round(rgb[2] * factor)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function ClothRenderer(mainCanvas, chartCanvas) {
    this.mainCanvas = mainCanvas;
    this.mainCtx = mainCanvas.getContext('2d', { willReadFrequently: true });
    this.chartCanvas = chartCanvas;
    this.chartCtx = chartCanvas.getContext('2d', { willReadFrequently: true });
    this.viewMode = 'shaded'; // 'shaded' | 'heatmap'
    this.reducedMotion = false;
  }

  ClothRenderer.prototype.setViewMode = function (mode) {
    this.viewMode = mode === 'heatmap' ? 'heatmap' : 'shaded';
  };

  ClothRenderer.prototype.setReducedMotion = function (flag) {
    this.reducedMotion = Boolean(flag);
  };

  ClothRenderer.prototype.renderViewport = function (sim, hoverIndex) {
    const ctx = this.mainCtx;
    const W = Scene.SCENE_CONFIG.canvasWidth;
    const H = Scene.SCENE_CONFIG.canvasHeight;
    const ui = Scene.PALETTE.ui;

    // 1. Background & engineering wind-tunnel grid
    ctx.fillStyle = ui.bg_viewport;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = ui.bg_viewport_grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 40; x < W; x += 40) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, sim.floorY);
    }
    for (let y = 40; y < sim.floorY; y += 40) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();

    // 2. Wind vector streamlines (static in reduced-motion, animated otherwise)
    this._drawWindField(ctx, sim, W, ui);

    // 3. Wind-tunnel floor & mounting rail/pole
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, sim.floorY, W, H - sim.floorY);
    ctx.strokeStyle = ui.floor_line;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(0, sim.floorY);
    ctx.lineTo(W, sim.floorY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('风洞底面 y = ' + sim.floorY + ' px (1 m = 100 px)', W - 260, sim.floorY + 24);

    // Mounting hardware visual cue
    ctx.save();
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (sim.mountMode === 'flag') {
      ctx.moveTo(sim.originX, sim.originY - 12);
      ctx.lineTo(sim.originX, sim.floorY);
    } else {
      ctx.moveTo(sim.originX - 14, sim.originY);
      ctx.lineTo(sim.originX + (sim.cols - 1) * sim.restLength + 14, sim.originY);
    }
    ctx.stroke();
    ctx.restore();

    // 4. Collision sphere (drawn behind cloth if cloth is in front, with rim highlight)
    if (sim.sphere.enabled) {
      this._drawSphere(ctx, sim.sphere, ui);
    }

    // 5. Cloth mesh triangles (normal-lit or strain heatmap)
    this._drawCloth(ctx, sim, hoverIndex, ui);

    // 6. On-canvas engineering HUD badge (dynamic width prevents right-edge clipping)
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    const m = sim.lastMetrics || sim.computeMetrics();
    const hudText =
      'Step ' + m.step + ' | ' + sim.material.id.toUpperCase() +
      ' | Wind ' + m.wind_speed.toFixed(1) + 'm/s | Strain ' + m.max_strain_pct.toFixed(2) + '%';
    const hudW = Math.max(336, Math.ceil(ctx.measureText(hudText).width) + 22);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.fillRect(14, 14, hudW, 34);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(14, 14, hudW, 34);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(hudText, 24, 35);
  };

  ClothRenderer.prototype._drawWindField = function (ctx, sim, W, ui) {
    if (sim.windSpeed <= 0.05) {
      ctx.fillStyle = '#64748B';
      ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('风速 0.0 m/s（无风静止工况）', 18, sim.floorY - 14);
      return;
    }

    const rad = (sim.windAngleDeg * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const arrowLen = 28 + sim.windSpeed * 2.4;
    const phase = this.reducedMotion ? 0 : ((sim.simTime * sim.windSpeed * 18) % 120);

    ctx.save();
    ctx.strokeStyle = ui.wind_arrow;
    ctx.fillStyle = ui.wind_arrow;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 1.6;

    for (let row = 0; row < 5; row++) {
      const baseY = 90 + row * 85;
      for (let col = 0; col < 7; col++) {
        const startX = ((col * 125 + phase) % (W - 40)) + 20;
        const startY = baseY + Math.sin(col + row) * 8;
        const endX = startX + dx * arrowLen;
        const endY = startY + dy * arrowLen;

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // Arrowhead
        const head = 6;
        ctx.beginPath();
        ctx.moveTo(endX, endY);
        ctx.lineTo(endX - head * Math.cos(rad - 0.45), endY - head * Math.sin(rad - 0.45));
        ctx.lineTo(endX - head * Math.cos(rad + 0.45), endY - head * Math.sin(rad + 0.45));
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  };

  ClothRenderer.prototype._drawSphere = function (ctx, sphere, ui) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      sphere.x - sphere.radius * 0.32,
      sphere.y - sphere.radius * 0.32,
      sphere.radius * 0.1,
      sphere.x,
      sphere.y,
      sphere.radius
    );
    grad.addColorStop(0, ui.sphere_highlight);
    grad.addColorStop(0.65, ui.sphere_fill);
    grad.addColorStop(1, '#334155');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sphere.x, sphere.y, sphere.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('碰撞球 R=' + Math.round(sphere.radius), sphere.x, sphere.y + 4);
    ctx.restore();
  };

  ClothRenderer.prototype._drawCloth = function (ctx, sim, hoverIndex, ui) {
    const baseHex = sim.material.base_color;
    const isHeatmap = this.viewMode === 'heatmap';

    // Light direction for pseudo-3D normal shading
    const lx = -0.35;
    const ly = -0.45;
    const lz = 0.82;

    for (let t = 0; t < sim.triangles.length; t++) {
      const tri = sim.triangles[t];
      const p0 = sim.particles[tri[0]];
      const p1 = sim.particles[tri[1]];
      const p2 = sim.particles[tri[2]];

      if (isHeatmap) {
        const avgStrainPct = ((p0.strain + p1.strain + p2.strain) / 3) * 100;
        ctx.fillStyle = strainToColor(avgStrainPct);
      } else {
        const e1x = p1.x - p0.x;
        const e1y = p1.y - p0.y;
        const e1z = p1.z - p0.z;
        const e2x = p2.x - p0.x;
        const e2y = p2.y - p0.y;
        const e2z = p2.z - p0.z;
        const nx = e1y * e2z - e1z * e2y;
        const ny = e1z * e2x - e1x * e2z;
        const nz = e1x * e2y - e1y * e2x;
        const len = Math.hypot(nx, ny, nz) || 1;
        const dot = Math.abs((nx * lx + ny * ly + nz * lz) / len);
        const shade = 0.56 + 0.50 * dot;
        ctx.fillStyle = shadeHex(baseHex, shade);
      }

      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp structural mesh weave lines
    ctx.strokeStyle = isHeatmap ? 'rgba(15, 23, 42, 0.30)' : 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let i = 0; i < sim.structuralConstraints.length; i++) {
      const c = sim.structuralConstraints[i];
      const pA = sim.particles[c.a];
      const pB = sim.particles[c.b];
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
    }
    ctx.stroke();

    // Highlight bottom-right tip probe node
    const tip = sim.particles[sim.indexOf(sim.cols - 1, sim.rows - 1)];
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = Scene.PALETTE.curves.tip_displacement;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Pinned nodes clearly highlighted with high-contrast markers
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      if (!p.pinned) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = ui.pin_marker;
      ctx.fill();
      ctx.strokeStyle = ui.pin_stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Hovered or dragged particle highlight
    const activeIdx = sim.dragState.active ? sim.dragState.particleIndex : hoverIndex;
    if (activeIdx >= 0 && activeIdx < sim.particles.length) {
      const hp = sim.particles[activeIdx];
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, 8, 0, Math.PI * 2);
      ctx.strokeStyle = '#F0E442';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  };

  /**
   * Renders real-time dual telemetry curves:
   *   Left Y-axis: Total mechanical energy E (J)
   *   Right Y-axis: Max structural strain (%) & Tip displacement (px scaled)
   */
  ClothRenderer.prototype.renderTelemetry = function (sim) {
    const ctx = this.chartCtx;
    const W = this.chartCanvas.width;
    const H = this.chartCanvas.height;
    const curves = Scene.PALETTE.curves;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    const padL = 56;
    const padR = 56;
    const padT = 26;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    // Frame & grid
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#94A3B8';
    ctx.strokeRect(padL, padT, plotW, plotH);

    // Legend header: palette-colored line swatches paired with high-contrast (#0F172A, 17.8:1) labels
    const legendItems = [
      { x: padL, color: curves.total_energy, dash: [], label: '总能量 E (J)' },
      { x: padL + 130, color: curves.max_strain, dash: [6, 3], label: '最大拉伸率 (%)' },
      { x: padL + 275, color: curves.tip_displacement, dash: [2, 3], label: '末端位移 (px)' }
    ];
    ctx.font = '12px sans-serif';
    for (let i = 0; i < legendItems.length; i++) {
      const it = legendItems[i];
      ctx.save();
      ctx.strokeStyle = it.color;
      ctx.lineWidth = 2.6;
      ctx.setLineDash(it.dash);
      ctx.beginPath();
      ctx.moveTo(it.x, 12);
      ctx.lineTo(it.x + 22, 12);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#0F172A';
      ctx.fillText(it.label, it.x + 27, 16);
    }

    const hist = sim.history;
    if (!hist || hist.length < 2) {
      ctx.fillStyle = '#64748B';
      ctx.fillText('运行或点击“单步”开始记录能量与形变曲线…', padL + 12, padT + plotH / 2);
      return;
    }

    // Window last 360 steps for readability
    const windowSize = 360;
    const startIdx = Math.max(0, hist.length - windowSize);
    const slice = hist.slice(startIdx);
    const n = slice.length;

    let minE = Infinity;
    let maxE = -Infinity;
    let maxDisp = 10;
    for (let i = 0; i < n; i++) {
      const e = slice[i].total_energy;
      if (e < minE) minE = e;
      if (e > maxE) maxE = e;
      if (slice[i].tip_disp_px > maxDisp) maxDisp = slice[i].tip_disp_px;
    }
    if (maxE - minE < 1e-4) {
      minE = Math.max(0, minE - 1);
      maxE = maxE + 1;
    }
    const maxStrainAxis = 6.0; // Fixed 0..6% scale so 5% threshold line is always visible

    // 5% strain reference line
    const y5 = padT + plotH * (1 - 5.0 / maxStrainAxis);
    ctx.save();
    ctx.strokeStyle = 'rgba(213, 94, 0, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, y5);
    ctx.lineTo(W - padR, y5);
    ctx.stroke();
    ctx.restore();

    // 1. Total Energy curve (solid blue)
    ctx.strokeStyle = curves.total_energy;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = padL + (plotW * i) / (n - 1);
      const y = padT + plotH * (1 - (slice[i].total_energy - minE) / (maxE - minE));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 2. Max Strain curve (dashed orange)
    ctx.save();
    ctx.strokeStyle = curves.max_strain;
    ctx.lineWidth = 2.0;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = padL + (plotW * i) / (n - 1);
      const val = Math.min(maxStrainAxis, slice[i].max_strain_pct);
      const y = padT + plotH * (1 - val / maxStrainAxis);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // 3. Tip displacement curve (dotted green)
    ctx.save();
    ctx.strokeStyle = curves.tip_displacement;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = padL + (plotW * i) / (n - 1);
      const y = padT + plotH * (1 - slice[i].tip_disp_px / maxDisp);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // Axis ticks
    ctx.fillStyle = '#334155';
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(maxE.toFixed(1) + 'J', 4, padT + 8);
    ctx.fillText(minE.toFixed(1) + 'J', 4, padT + plotH);
    ctx.fillText('6.0%', W - padR + 6, padT + 8);
    ctx.fillText('0.0%', W - padR + 6, padT + plotH);
    ctx.fillText('Step ' + slice[0].step, padL, H - 8);
    ctx.fillText('Step ' + slice[n - 1].step, W - padR - 64, H - 8);
  };

  return {
    ClothRenderer: ClothRenderer,
    strainToColor: strainToColor
  };
});
