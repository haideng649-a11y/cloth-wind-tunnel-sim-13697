/* ============================================================================
 * app.js — UI Controller, Pointer/Touch/Keyboard Interactions, CSV Export,
 * Reduced-Motion Handling, and Deterministic Test Hook (window.__clothLab)
 * ============================================================================ */
(function () {
  'use strict';

  const Scene = window.ClothLabScene;
  const Physics = window.ClothLabPhysics;
  const RendererMod = window.ClothLabRenderer;

  const mainCanvas = document.getElementById('wind-canvas');
  const chartCanvas = document.getElementById('telemetry-canvas');

  const elMaterial = document.getElementById('material-select');
  const elMaterialSpecs = document.getElementById('material-specs');
  const elMount = document.getElementById('mount-select');
  const elViewMode = document.getElementById('view-mode-select');
  const elWindSpeed = document.getElementById('wind-speed');
  const elWindSpeedVal = document.getElementById('wind-speed-val');
  const elWindAngle = document.getElementById('wind-angle');
  const elWindAngleVal = document.getElementById('wind-angle-val');
  const elGravity = document.getElementById('gravity-slider');
  const elGravityVal = document.getElementById('gravity-val');
  const elIterations = document.getElementById('iterations-slider');
  const elIterationsVal = document.getElementById('iterations-val');
  const elGust = document.getElementById('gust-toggle');
  const elPinMode = document.getElementById('pin-mode-toggle');
  const elSphereToggle = document.getElementById('sphere-toggle');
  const elSphereRadius = document.getElementById('sphere-radius');
  const elSphereRadiusVal = document.getElementById('sphere-radius-val');
  const elReducedMotion = document.getElementById('reduced-motion-toggle');

  const btnPlayPause = document.getElementById('btn-play-pause');
  const btnStep = document.getElementById('btn-step');
  const btnReset = document.getElementById('btn-reset');
  const btnExportCsv = document.getElementById('btn-export-csv');
  const presetContainer = document.getElementById('wind-presets');
  const legendEl = document.getElementById('heatmap-legend');

  const readoutStep = document.getElementById('step-counter');
  const readoutEnergy = document.getElementById('readout-energy');
  const readoutStrain = document.getElementById('readout-strain');
  const readoutTip = document.getElementById('readout-tip');
  const readoutHash = document.getElementById('readout-hash');
  const statusLive = document.getElementById('status-live');

  const sim = new Physics.ClothSimulation();
  const renderer = new RendererMod.ClothRenderer(mainCanvas, chartCanvas);

  const mqReduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reducedMotion = Boolean(mqReduced && mqReduced.matches);
  let playing = !reducedMotion;
  let pinMode = false;
  let hoverIndex = -1;
  let draggingSphere = false;
  let lastTimestamp = null;
  let accumulator = 0;
  let lastCsvText = '';

  renderer.setReducedMotion(reducedMotion);
  elReducedMotion.checked = reducedMotion;

  function announce(msg) {
    if (statusLive) statusLive.textContent = msg;
  }

  function updateMaterialSpecs() {
    const m = sim.material;
    elMaterialSpecs.innerHTML =
      '<strong>' + m.name + '</strong>（教学近似 ~' + m.areal_density_gsm_approx + ' g/m²）<br>' +
      '质量 m=' + m.mass_per_node + ' · 结构刚度 ' + m.structural_stiffness +
      ' · 弯曲刚度 ' + m.bending_stiffness + ' · 阻尼 ' + m.damping;
  }

  function syncControlsFromSim() {
    elMaterial.value = sim.materialId;
    elMount.value = sim.mountMode;
    elWindSpeed.value = String(sim.windSpeed);
    elWindSpeedVal.textContent = sim.windSpeed.toFixed(1) + ' m/s';
    elWindAngle.value = String(sim.windAngleDeg);
    elWindAngleVal.textContent = sim.windAngleDeg.toFixed(0) + '°';
    elGravity.value = String(sim.gravity);
    elGravityVal.textContent = sim.gravity.toFixed(2) + ' m/s²';
    elIterations.value = String(sim.iterations);
    elIterationsVal.textContent = String(sim.iterations);
    elGust.checked = sim.gustEnabled;
    elSphereToggle.checked = sim.sphere.enabled;
    elSphereRadius.value = String(sim.sphere.radius);
    elSphereRadiusVal.textContent = Math.round(sim.sphere.radius) + ' px';
    btnPlayPause.textContent = playing ? '暂停 (Space)' : '播放 (Space)';
    btnPlayPause.setAttribute('aria-pressed', String(playing));
    updateMaterialSpecs();
  }

  function updateReadouts() {
    const m = sim.lastMetrics || sim.computeMetrics();
    readoutStep.textContent = m.step + ' (' + m.time_s.toFixed(2) + ' s)';
    readoutEnergy.textContent = m.total_energy.toFixed(3) + ' J';
    readoutStrain.textContent = m.max_strain_pct.toFixed(2) + ' %';
    readoutTip.textContent = m.tip_disp_px.toFixed(1) + ' px';
    readoutHash.textContent = sim.getStateHash();
  }

  function renderAll() {
    renderer.renderViewport(sim, hoverIndex);
    renderer.renderTelemetry(sim);
    updateReadouts();
  }

  // Populate wind preset buttons from Scene.WIND_PROFILES
  Scene.WIND_PROFILES.forEach(function (prof) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.dataset.profile = prof.id;
    btn.textContent = prof.name.split(' ')[0];
    btn.title = prof.description;
    btn.addEventListener('click', function () {
      sim.applyWindProfile(prof.id);
      syncControlsFromSim();
      renderAll();
      announce('已切换风场预设：' + prof.name);
    });
    presetContainer.appendChild(btn);
  });

  // Populate colorblind-safe strain heatmap legend
  Scene.PALETTE.strain_heatmap_stops.forEach(function (stop) {
    const item = document.createElement('span');
    item.className = 'legend-item';
    item.innerHTML =
      '<span class="legend-swatch" style="background:' + stop.color + '"></span>' +
      '<span>' + stop.label + '</span>';
    legendEl.appendChild(item);
  });

  // Control event listeners
  elMaterial.addEventListener('change', function () {
    sim.setMaterial(elMaterial.value);
    syncControlsFromSim();
    renderAll();
    announce('面料切换为 ' + sim.material.name);
  });

  elMount.addEventListener('change', function () {
    sim.setMountMode(elMount.value);
    syncControlsFromSim();
    renderAll();
    announce('挂载模式切换为 ' + (sim.mountMode === 'flag' ? '旗杆侧挂' : '窗帘顶挂'));
  });

  function syncLegendVisibility() {
    const isHeatmap = elViewMode.value === 'heatmap';
    legendEl.classList.toggle('is-active', isHeatmap);
    legendEl.hidden = !isHeatmap;
  }

  elViewMode.addEventListener('change', function () {
    renderer.setViewMode(elViewMode.value);
    syncLegendVisibility();
    renderAll();
  });

  elWindSpeed.addEventListener('input', function () {
    sim.setParams({ windSpeed: Number(elWindSpeed.value) });
    elWindSpeedVal.textContent = sim.windSpeed.toFixed(1) + ' m/s';
    renderAll();
  });

  elWindAngle.addEventListener('input', function () {
    sim.setParams({ windAngleDeg: Number(elWindAngle.value) });
    elWindAngleVal.textContent = sim.windAngleDeg.toFixed(0) + '°';
    renderAll();
  });

  elGravity.addEventListener('input', function () {
    sim.setParams({ gravity: Number(elGravity.value) });
    elGravityVal.textContent = sim.gravity.toFixed(2) + ' m/s²';
    renderAll();
  });

  elIterations.addEventListener('input', function () {
    sim.setParams({ iterations: Number(elIterations.value) });
    elIterationsVal.textContent = String(sim.iterations);
    renderAll();
  });

  elGust.addEventListener('change', function () {
    sim.setParams({ gustEnabled: elGust.checked, gustAmplitude: elGust.checked ? 3.2 : 0, gustFrequencyHz: 0.85 });
    renderAll();
  });

  elPinMode.addEventListener('change', function () {
    pinMode = elPinMode.checked;
    mainCanvas.dataset.mode = pinMode ? 'pin' : 'drag';
    announce(pinMode ? '已开启钉点模式：点击布料任意点固定或释放' : '已切换为布料拖拽模式');
  });

  elSphereToggle.addEventListener('change', function () {
    sim.setParams({ sphereEnabled: elSphereToggle.checked });
    renderAll();
    announce(sim.sphere.enabled ? '已放置风洞碰撞球（可在画布直接拖动）' : '已移除碰撞球');
  });

  elSphereRadius.addEventListener('input', function () {
    sim.setParams({ sphereRadius: Number(elSphereRadius.value) });
    elSphereRadiusVal.textContent = Math.round(sim.sphere.radius) + ' px';
    renderAll();
  });

  elReducedMotion.addEventListener('change', function () {
    reducedMotion = elReducedMotion.checked;
    renderer.setReducedMotion(reducedMotion);
    if (reducedMotion) {
      playing = false;
      syncControlsFromSim();
    }
    renderAll();
    announce(reducedMotion ? '已开启低动效静态预览模式' : '已关闭低动效模式');
  });

  btnPlayPause.addEventListener('click', function () {
    playing = !playing;
    lastTimestamp = null;
    syncControlsFromSim();
    announce(playing ? '仿真继续运行' : '仿真已暂停');
  });

  btnStep.addEventListener('click', function () {
    playing = false;
    sim.stepOnce();
    syncControlsFromSim();
    renderAll();
  });

  btnReset.addEventListener('click', function () {
    sim.reset();
    accumulator = 0;
    lastTimestamp = null;
    renderAll();
    announce('实验已重置为确定性初始状态');
  });

  btnExportCsv.addEventListener('click', function () {
    const csv = sim.exportCSV();
    lastCsvText = csv;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cloth_wind_tunnel_' + sim.materialId + '_step' + sim.stepCount + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    announce('已导出 ' + sim.stepCount + ' 步实验 CSV 记录');
  });

  // Pointer & touch interactions on canvas (cloth drag, pin/unpin, sphere drag)
  function canvasCoords(ev) {
    const rect = mainCanvas.getBoundingClientRect();
    const scaleX = mainCanvas.width / rect.width;
    const scaleY = mainCanvas.height / rect.height;
    return {
      x: (ev.clientX - rect.left) * scaleX,
      y: (ev.clientY - rect.top) * scaleY
    };
  }

  mainCanvas.addEventListener('pointerdown', function (ev) {
    const pos = canvasCoords(ev);
    // Check collision sphere hit first if enabled and not in pin mode
    if (sim.sphere.enabled && !pinMode && !ev.shiftKey) {
      const ds = Math.hypot(pos.x - sim.sphere.x, pos.y - sim.sphere.y);
      if (ds <= sim.sphere.radius + 6) {
        draggingSphere = true;
        mainCanvas.setPointerCapture(ev.pointerId);
        return;
      }
    }

    const nearest = sim.findNearestParticle(pos.x, pos.y, 32);
    if (nearest < 0) return;

    if (pinMode || ev.shiftKey) {
      const pinned = sim.togglePin(nearest);
      renderAll();
      announce(pinned ? '已钉住质点 #' + nearest : '已解除质点 #' + nearest + ' 钉固');
      return;
    }

    sim.beginDrag(nearest, pos.x, pos.y);
    mainCanvas.setPointerCapture(ev.pointerId);
    renderAll();
  });

  mainCanvas.addEventListener('pointermove', function (ev) {
    const pos = canvasCoords(ev);
    if (draggingSphere) {
      const r = sim.sphere.radius;
      sim.sphere.x = Math.max(r + 12, Math.min(Scene.SCENE_CONFIG.canvasWidth - r - 12, pos.x));
      sim.sphere.y = Math.max(r + 12, Math.min(sim.floorY - r - 4, pos.y));
      renderAll();
      return;
    }
    if (sim.dragState.active) {
      sim.updateDrag(pos.x, pos.y);
      if (!playing) {
        sim.stepOnce();
        renderAll();
      }
      return;
    }
    const nextHover = sim.findNearestParticle(pos.x, pos.y, 26);
    if (nextHover !== hoverIndex) {
      hoverIndex = nextHover;
      if (!playing) renderAll();
    }
  });

  function endPointer() {
    draggingSphere = false;
    sim.endDrag();
  }
  mainCanvas.addEventListener('pointerup', endPointer);
  mainCanvas.addEventListener('pointercancel', endPointer);

  // Keyboard shortcuts for full accessibility
  document.addEventListener('keydown', function (ev) {
    const tag = (ev.target && ev.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (ev.code === 'Space') {
      ev.preventDefault();
      btnPlayPause.click();
    } else if (ev.key === '.') {
      ev.preventDefault();
      btnStep.click();
    } else if (ev.key === 'r' || ev.key === 'R') {
      ev.preventDefault();
      btnReset.click();
    } else if (ev.key === 'ArrowRight') {
      ev.preventDefault();
      sim.setParams({ windSpeed: sim.windSpeed + 1 });
      syncControlsFromSim();
      renderAll();
    } else if (ev.key === 'ArrowLeft') {
      ev.preventDefault();
      sim.setParams({ windSpeed: sim.windSpeed - 1 });
      syncControlsFromSim();
      renderAll();
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      sim.setParams({ windAngleDeg: sim.windAngleDeg + 5 });
      syncControlsFromSim();
      renderAll();
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      sim.setParams({ windAngleDeg: sim.windAngleDeg - 5 });
      syncControlsFromSim();
      renderAll();
    }
  });

  // Fixed-timestep animation loop (rendering decoupled from physics dt = 1/120 s)
  function frameLoop(ts) {
    if (playing) {
      if (lastTimestamp === null) lastTimestamp = ts;
      const elapsed = Math.min(0.05, Math.max(0, (ts - lastTimestamp) / 1000));
      lastTimestamp = ts;
      accumulator += elapsed;

      const dt = sim.dt;
      let substeps = 0;
      const maxSubstepsPerFrame = 6;
      while (accumulator >= dt && substeps < maxSubstepsPerFrame) {
        sim.stepOnce();
        accumulator -= dt;
        substeps++;
      }
      renderAll();
    }
    window.requestAnimationFrame(frameLoop);
  }

  // Deterministic read/test harness API for automated browser verification
  window.__clothLab = {
    getSim: function () { return sim; },
    pause: function () { playing = false; syncControlsFromSim(); },
    play: function () { playing = true; lastTimestamp = null; syncControlsFromSim(); },
    reset: function () { sim.reset(); accumulator = 0; renderAll(); return sim.getStateHash(); },
    step: function (n) {
      playing = false;
      const m = sim.stepMany(n || 1);
      syncControlsFromSim();
      renderAll();
      return m;
    },
    setParams: function (p) {
      sim.setParams(p);
      syncControlsFromSim();
      renderAll();
    },
    setViewMode: function (mode) {
      elViewMode.value = mode;
      renderer.setViewMode(mode);
      syncLegendVisibility();
      renderAll();
    },
    getMetrics: function () { return sim.lastMetrics || sim.computeMetrics(); },
    getStateHash: function () { return sim.getStateHash(); },
    getExportedCSV: function () { return sim.exportCSV(); },
    getReducedMotion: function () { return reducedMotion; }
  };

  syncLegendVisibility();
  syncControlsFromSim();
  renderAll();
  window.requestAnimationFrame(frameLoop);
})();
