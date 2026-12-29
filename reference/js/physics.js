/* ============================================================================
 * physics.js — Deterministic Verlet Mass-Spring Cloth Engine
 * Features:
 *   - Fixed substep dt = 1/120 s (decoupled from display refresh rate)
 *   - Mulberry32 seeded PRNG (no Math.random(), exact bit-for-bit reset)
 *   - Structural, Shear, and Bending distance constraints (configurable iterations)
 *   - Spatial Hash broad-phase + exact Sphere & Floor collision resolution
 *   - Triangle-normal projected aerodynamic wind force + tangential skin drag
 *   - Real-time mechanical energy (Ek + Ep + Ee), max structural strain, tip disp
 *   - Exact step-aligned CSV experiment exporter & deterministic trajectory hash
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./scene.js'));
  } else {
    root.ClothLabPhysics = factory(root.ClothLabScene);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Scene) {
  'use strict';

  /**
   * Deterministic Mulberry32 PRNG.
   * Ensures identical wind turbulence sequences across browsers and Node.js.
   */
  function createPRNG(seed) {
    let state = (seed >>> 0) || 13697;
    return {
      next: function () {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      getState: function () {
        return state >>> 0;
      }
    };
  }

  /**
   * Lightweight 2D Spatial Hash grid for broad-phase sphere-cloth collision.
   * Buckets particle indices by floor(x / cellSize), floor(y / cellSize).
   */
  function SpatialHash(cellSize) {
    this.cellSize = cellSize;
    this.buckets = new Map();
    this.lastCandidateCount = 0;
  }

  SpatialHash.prototype.clear = function () {
    this.buckets.clear();
  };

  SpatialHash.prototype._key = function (cx, cy) {
    return (cx << 16) ^ (cy & 0xffff);
  };

  SpatialHash.prototype.insert = function (idx, x, y) {
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    const key = this._key(cx, cy);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = [];
      this.buckets.set(key, bucket);
    }
    bucket.push(idx);
  };

  SpatialHash.prototype.queryAABB = function (minX, minY, maxX, maxY) {
    const cMinX = Math.floor(minX / this.cellSize);
    const cMaxX = Math.floor(maxX / this.cellSize);
    const cMinY = Math.floor(minY / this.cellSize);
    const cMaxY = Math.floor(maxY / this.cellSize);
    const out = [];
    for (let cy = cMinY; cy <= cMaxY; cy++) {
      for (let cx = cMinX; cx <= cMaxX; cx++) {
        const bucket = this.buckets.get(this._key(cx, cy));
        if (bucket) {
          for (let i = 0; i < bucket.length; i++) {
            out.push(bucket[i]);
          }
        }
      }
    }
    this.lastCandidateCount = out.length;
    return out;
  };

  /**
   * Deterministic FNV-1a 64-bit hex digest (split into two 32-bit hashes for
   * fast zero-dependency browser + Node parity).
   */
  function fnv1aHex(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (c + (i & 0xff));
      h2 = Math.imul(h2, 0x01000193) >>> 0;
    }
    return (
      ('00000000' + h1.toString(16)).slice(-8) +
      ('00000000' + h2.toString(16)).slice(-8)
    );
  }

  /**
   * Core Cloth Wind-Tunnel Simulation.
   */
  function ClothSimulation(options) {
    const cfg = Scene.SCENE_CONFIG;
    options = options || {};

    this.cols = cfg.cols;
    this.rows = cfg.rows;
    this.restLength = cfg.restLength;
    this.originX = cfg.originX;
    this.originY = cfg.originY;
    this.floorY = cfg.floorY;
    this.floorMargin = cfg.floorMargin;
    this.pixelsPerMeter = cfg.pixelsPerMeter;
    this.dt = cfg.fixedDt;
    this.seed = typeof options.seed === 'number' ? options.seed : cfg.defaultSeed;

    this.mountMode = options.mountMode || cfg.defaultMount;
    this.materialId = options.materialId || cfg.defaultMaterial;
    this.material = Scene.getMaterialById(this.materialId);

    const windPreset = Scene.getWindProfileById(options.windProfile || cfg.defaultWindProfile);
    this.windSpeed = typeof options.windSpeed === 'number' ? options.windSpeed : windPreset.wind_speed;
    this.windAngleDeg = typeof options.windAngleDeg === 'number' ? options.windAngleDeg : windPreset.wind_angle_deg;
    this.gustEnabled = typeof options.gustEnabled === 'boolean' ? options.gustEnabled : windPreset.gust_enabled;
    this.gustAmplitude = typeof options.gustAmplitude === 'number' ? options.gustAmplitude : windPreset.gust_amplitude;
    this.gustFrequencyHz = typeof options.gustFrequencyHz === 'number' ? options.gustFrequencyHz : windPreset.gust_frequency_hz;
    this.gravity = typeof options.gravity === 'number' ? options.gravity : windPreset.gravity;
    this.iterations = typeof options.iterations === 'number' ? options.iterations : cfg.defaultIterations;

    this.sphere = {
      enabled: options.sphereEnabled !== undefined ? Boolean(options.sphereEnabled) : cfg.defaultSphere.enabled,
      x: options.sphereX !== undefined ? options.sphereX : cfg.defaultSphere.x,
      y: options.sphereY !== undefined ? options.sphereY : cfg.defaultSphere.y,
      z: 0,
      radius: options.sphereRadius !== undefined ? options.sphereRadius : cfg.defaultSphere.radius
    };

    // Optional interactive drag target
    this.dragState = {
      active: false,
      particleIndex: -1,
      targetX: 0,
      targetY: 0
    };

    this.spatialHash = new SpatialHash(cfg.spatialHashCellSize);
    this.particles = [];
    this.constraints = [];
    this.structuralConstraints = [];
    this.triangles = [];
    this.history = [];
    this.stepCount = 0;
    this.simTime = 0;
    this.prng = createPRNG(this.seed);
    this.lastMetrics = null;
    this.lastEffectiveWind = { x: 0, y: 0, z: 0 };

    this.reset();
  }

  ClothSimulation.prototype.indexOf = function (c, r) {
    return r * this.cols + c;
  };

  ClothSimulation.prototype._isDefaultPinned = function (c, r) {
    if (this.mountMode === 'flag') {
      return c === 0 && (r === 0 || r === 3 || r === 6 || r === 9 || r === this.rows - 1);
    }
    // Default curtain mount: top edge pinned at even intervals
    return r === 0 && (c % 4 === 0 || c === this.cols - 1);
  };

  ClothSimulation.prototype.reset = function () {
    this.stepCount = 0;
    this.simTime = 0;
    this.prng = createPRNG(this.seed);
    this.history = [];
    this.dragState.active = false;
    this.dragState.particleIndex = -1;

    this.particles = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = this.originX + c * this.restLength;
        const y = this.originY + r * this.restLength;
        const z = 0;
        const pinned = this._isDefaultPinned(c, r);
        this.particles.push({
          index: r * this.cols + c,
          c: c,
          r: r,
          x: x,
          y: y,
          z: z,
          prevX: x,
          prevY: y,
          prevZ: z,
          initX: x,
          initY: y,
          initZ: z,
          ax: 0,
          ay: 0,
          az: 0,
          pinned: pinned,
          strain: 0
        });
      }
    }

    this._buildTopology();
    this.lastEffectiveWind = this._computeWindVector(0);
    this.lastMetrics = this.computeMetrics();
    return this.lastMetrics;
  };

  ClothSimulation.prototype._buildTopology = function () {
    this.constraints = [];
    this.structuralConstraints = [];
    this.triangles = [];

    const mat = this.material;
    const L = this.restLength;
    const diagL = L * Math.SQRT2;
    const bendL = L * 2;

    const addConstraint = (a, b, rest, type, stiffness) => {
      const cObj = { a: a, b: b, rest: rest, type: type, stiffness: stiffness };
      this.constraints.push(cObj);
      if (type === 'structural') {
        this.structuralConstraints.push(cObj);
      }
    };

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = this.indexOf(c, r);
        // Structural constraints
        if (c + 1 < this.cols) {
          addConstraint(idx, this.indexOf(c + 1, r), L, 'structural', mat.structural_stiffness);
        }
        if (r + 1 < this.rows) {
          addConstraint(idx, this.indexOf(c, r + 1), L, 'structural', mat.structural_stiffness);
        }
        // Shear constraints
        if (c + 1 < this.cols && r + 1 < this.rows) {
          addConstraint(idx, this.indexOf(c + 1, r + 1), diagL, 'shear', mat.shear_stiffness);
          addConstraint(this.indexOf(c + 1, r), this.indexOf(c, r + 1), diagL, 'shear', mat.shear_stiffness);
        }
        // Bending constraints (skip-one)
        if (c + 2 < this.cols) {
          addConstraint(idx, this.indexOf(c + 2, r), bendL, 'bending', mat.bending_stiffness);
        }
        if (r + 2 < this.rows) {
          addConstraint(idx, this.indexOf(c, r + 2), bendL, 'bending', mat.bending_stiffness);
        }
        // Mesh triangles for aerodynamic normal force & rendering
        if (c + 1 < this.cols && r + 1 < this.rows) {
          const i00 = idx;
          const i10 = this.indexOf(c + 1, r);
          const i01 = this.indexOf(c, r + 1);
          const i11 = this.indexOf(c + 1, r + 1);
          this.triangles.push([i00, i10, i11]);
          this.triangles.push([i00, i11, i01]);
        }
      }
    }
  };

  ClothSimulation.prototype.setMaterial = function (materialId) {
    this.material = Scene.getMaterialById(materialId);
    this.materialId = this.material.id;
    // Update stiffness on existing constraints without losing live positions
    for (let i = 0; i < this.constraints.length; i++) {
      const c = this.constraints[i];
      if (c.type === 'structural') c.stiffness = this.material.structural_stiffness;
      else if (c.type === 'shear') c.stiffness = this.material.shear_stiffness;
      else c.stiffness = this.material.bending_stiffness;
    }
  };

  ClothSimulation.prototype.setMountMode = function (mountMode) {
    this.mountMode = mountMode === 'flag' ? 'flag' : 'curtain';
    this.reset();
  };

  ClothSimulation.prototype.applyWindProfile = function (profileId) {
    const p = Scene.getWindProfileById(profileId);
    this.windSpeed = p.wind_speed;
    this.windAngleDeg = p.wind_angle_deg;
    this.gustEnabled = p.gust_enabled;
    this.gustAmplitude = p.gust_amplitude;
    this.gustFrequencyHz = p.gust_frequency_hz;
    this.gravity = p.gravity;
  };

  ClothSimulation.prototype._clampSphereBounds = function () {
    const r = this.sphere.radius;
    const minX = r + 12;
    const maxX = Scene.SCENE_CONFIG.canvasWidth - r - 12;
    const minY = r + 12;
    const maxY = this.floorY - r - 4;
    this.sphere.x = Math.max(minX, Math.min(maxX, this.sphere.x));
    this.sphere.y = Math.max(minY, Math.min(maxY, this.sphere.y));

    // Keep sphere clear of fixed pinned anchors (prevents pins sitting inside sphere interior)
    const pinClearance = r + 4;
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (!p.pinned) continue;
        const dx = this.sphere.x - p.x;
        const dy = this.sphere.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < pinClearance) {
          if (dist < 1e-6) {
            this.sphere.y += pinClearance;
          } else {
            const push = (pinClearance - dist) / dist;
            this.sphere.x += dx * push;
            this.sphere.y += dy * push;
          }
          this.sphere.x = Math.max(minX, Math.min(maxX, this.sphere.x));
          this.sphere.y = Math.max(minY, Math.min(maxY, this.sphere.y));
          moved = true;
        }
      }
      if (!moved) break;
    }
  };

  ClothSimulation.prototype.setParams = function (params) {
    if (!params) return;
    if (params.materialId !== undefined) this.setMaterial(params.materialId);
    if (params.windSpeed !== undefined) this.windSpeed = Math.max(0, Math.min(18, Number(params.windSpeed)));
    if (params.windAngleDeg !== undefined) this.windAngleDeg = Math.max(-45, Math.min(45, Number(params.windAngleDeg)));
    if (params.gustEnabled !== undefined) this.gustEnabled = Boolean(params.gustEnabled);
    if (params.gustAmplitude !== undefined) this.gustAmplitude = Number(params.gustAmplitude);
    if (params.gustFrequencyHz !== undefined) this.gustFrequencyHz = Number(params.gustFrequencyHz);
    if (params.gravity !== undefined) this.gravity = Math.max(0, Math.min(18, Number(params.gravity)));
    if (params.iterations !== undefined) {
      this.iterations = Math.max(Scene.SCENE_CONFIG.minIterations, Math.min(Scene.SCENE_CONFIG.maxIterations, Math.round(Number(params.iterations))));
    }
    if (params.sphereEnabled !== undefined) this.sphere.enabled = Boolean(params.sphereEnabled);
    if (params.sphereRadius !== undefined) {
      this.sphere.radius = Math.max(Scene.SCENE_CONFIG.defaultSphere.minRadius, Math.min(Scene.SCENE_CONFIG.defaultSphere.maxRadius, Number(params.sphereRadius)));
    }
    if (params.sphereX !== undefined) this.sphere.x = Number(params.sphereX);
    if (params.sphereY !== undefined) this.sphere.y = Number(params.sphereY);
    if (params.sphereRadius !== undefined || params.sphereX !== undefined || params.sphereY !== undefined) {
      this._clampSphereBounds();
    }
    if (params.mountMode !== undefined && params.mountMode !== this.mountMode) {
      this.setMountMode(params.mountMode);
    }
  };

  ClothSimulation.prototype.togglePin = function (idx) {
    if (idx < 0 || idx >= this.particles.length) return false;
    const p = this.particles[idx];
    p.pinned = !p.pinned;
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevZ = p.z;
    return p.pinned;
  };

  ClothSimulation.prototype.setPin = function (idx, pinned) {
    if (idx < 0 || idx >= this.particles.length) return false;
    const p = this.particles[idx];
    p.pinned = Boolean(pinned);
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevZ = p.z;
    return p.pinned;
  };

  ClothSimulation.prototype.findNearestParticle = function (x, y, maxDist) {
    let bestIdx = -1;
    let bestD2 = (maxDist || 28) * (maxDist || 28);
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  ClothSimulation.prototype.beginDrag = function (idx, x, y) {
    if (idx < 0 || idx >= this.particles.length) return;
    this.dragState.active = true;
    this.dragState.particleIndex = idx;
    this.dragState.targetX = x;
    this.dragState.targetY = y;
  };

  ClothSimulation.prototype.updateDrag = function (x, y) {
    if (!this.dragState.active) return;
    this.dragState.targetX = x;
    this.dragState.targetY = y;
  };

  ClothSimulation.prototype.endDrag = function () {
    this.dragState.active = false;
    this.dragState.particleIndex = -1;
  };

  /**
   * Computes deterministic wind velocity vector (in px/s) for the current step.
   */
  ClothSimulation.prototype._computeWindVector = function (timeSec) {
    if (this.windSpeed <= 0 && !this.gustEnabled) {
      return { x: 0, y: 0, z: 0 };
    }
    const rad = (this.windAngleDeg * Math.PI) / 180;
    let speed = this.windSpeed;
    let flutterZ = 0;
    if (this.gustEnabled && this.windSpeed > 0) {
      const harmonic = Math.sin(2 * Math.PI * this.gustFrequencyHz * timeSec);
      const jitter = (this.prng.next() - 0.5) * 0.6;
      speed = Math.max(0, speed + this.gustAmplitude * (0.75 * harmonic + 0.25 * jitter));
      flutterZ = (this.prng.next() - 0.5) * 2.4;
    } else if (this.windSpeed > 0) {
      // Gentle deterministic vortex-shedding out-of-plane wave for 3D cloth ripples
      flutterZ = Math.sin(timeSec * 3.8) * 1.15;
    }

    const pxSpeed = speed * this.pixelsPerMeter;
    // Slight oblique Z component allows true 3D triangle-normal projection on the fabric sheet
    return {
      x: Math.cos(rad) * pxSpeed,
      y: Math.sin(rad) * pxSpeed,
      z: (0.16 * speed + flutterZ) * this.pixelsPerMeter
    };
  };

  /**
   * Advances physics by exactly ONE deterministic substep (dt = 1/120 s).
   */
  ClothSimulation.prototype.stepOnce = function () {
    const dt = this.dt;
    const dt2 = dt * dt;
    const mass = this.material.mass_per_node;
    const invMass = 1 / mass;
    const damping = this.material.damping;
    const gravityPx = this.gravity * this.pixelsPerMeter;
    const dragCoeff = this.material.aerodynamic_drag;

    // 1. Reset accelerations & apply gravity
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.ax = 0;
      p.ay = p.pinned ? 0 : gravityPx;
      p.az = 0;
    }

    // 2. Aerodynamic triangle-normal wind projection + tangential skin drag
    const wind = this._computeWindVector(this.simTime);
    this.lastEffectiveWind = wind;
    const windMagSq = wind.x * wind.x + wind.y * wind.y + wind.z * wind.z;

    if (windMagSq > 1e-8) {
      // Aerodynamic scales calibrated to 1 m = 100 px teaching scale so nominal
      // 10 m/s wind deflects Silk dramatically, Cotton moderately, Canvas mildly,
      // while remaining unconditionally stable at dt = 1/120 s.
      const normalAeroScale = 0.022 * dragCoeff;
      const skinAeroScale = 0.0085 * dragCoeff;

      for (let t = 0; t < this.triangles.length; t++) {
        const tri = this.triangles[t];
        const p0 = this.particles[tri[0]];
        const p1 = this.particles[tri[1]];
        const p2 = this.particles[tri[2]];

        // Local edge vectors and unnormalized face normal
        const e1x = p1.x - p0.x;
        const e1y = p1.y - p0.y;
        const e1z = p1.z - p0.z;
        const e2x = p2.x - p0.x;
        const e2y = p2.y - p0.y;
        const e2z = p2.z - p0.z;

        const nx = e1y * e2z - e1z * e2y;
        const ny = e1z * e2x - e1x * e2z;
        const nz = e1x * e2y - e1y * e2x;
        const nLen = Math.hypot(nx, ny, nz);
        if (nLen < 1e-6) continue;

        const invN = 1 / nLen;
        const unx = nx * invN;
        const uny = ny * invN;
        const unz = nz * invN;
        const area = 0.5 * nLen;

        // Average triangle velocity
        const vx = ((p0.x - p0.prevX) + (p1.x - p1.prevX) + (p2.x - p2.prevX)) / (3 * dt);
        const vy = ((p0.y - p0.prevY) + (p1.y - p1.prevY) + (p2.y - p2.prevY)) / (3 * dt);
        const vz = ((p0.z - p0.prevZ) + (p1.z - p1.prevZ) + (p2.z - p2.prevZ)) / (3 * dt);

        // Spatial traveling ripple wave phase for realistic wind-tunnel flutter
        const cx = (p0.x + p1.x + p2.x) / 3;
        const cy = (p0.y + p1.y + p2.y) / 3;
        const spatialWave = 1 + 0.24 * Math.sin(0.032 * cx - this.simTime * 8.5 + 0.015 * cy);

        const rvx = Math.max(-2400, Math.min(2400, wind.x * spatialWave - vx));
        const rvy = Math.max(-2400, Math.min(2400, wind.y * spatialWave - vy));
        const rvz = Math.max(-1200, Math.min(1200, wind.z * spatialWave - vz));

        // Project relative wind onto triangle unit normal
        const vDotN = rvx * unx + rvy * uny + rvz * unz;

        // Normal aerodynamic pressure force + tangential skin friction drag
        const fnX = unx * vDotN * area * normalAeroScale;
        const fnY = uny * vDotN * area * normalAeroScale;
        const fnZ = unz * vDotN * area * normalAeroScale;

        const tx = rvx - unx * vDotN;
        const ty = rvy - uny * vDotN;
        const tz = rvz - unz * vDotN;

        const ftX = tx * area * skinAeroScale;
        const ftY = ty * area * skinAeroScale;
        const ftZ = tz * area * skinAeroScale;

        const fx = Math.max(-3600, Math.min(3600, ((fnX + ftX) / 3) * invMass));
        const fy = Math.max(-3600, Math.min(3600, ((fnY + ftY) / 3) * invMass));
        const fz = Math.max(-2400, Math.min(2400, ((fnZ + ftZ) / 3) * invMass));

        if (!p0.pinned) { p0.ax += fx; p0.ay += fy; p0.az += fz; }
        if (!p1.pinned) { p1.ax += fx; p1.ay += fy; p1.az += fz; }
        if (!p2.pinned) { p2.ax += fx; p2.ay += fy; p2.az += fz; }
      }
    }

    // 3. Verlet Integration (with velocity damping)
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.pinned) continue;

      const vx = (p.x - p.prevX) * damping;
      const vy = (p.y - p.prevY) * damping;
      const vz = (p.z - p.prevZ) * damping;

      p.prevX = p.x;
      p.prevY = p.y;
      p.prevZ = p.z;

      p.x += vx + p.ax * dt2;
      p.y += vy + p.ay * dt2;
      // Gentle out-of-plane restoring spring keeps cloth within wind-tunnel depth slice
      p.z += (vz + p.az * dt2) * 0.992;
      if (Math.abs(p.z) > 48) {
        p.z = Math.sign(p.z) * 48;
      }
    }

    // Apply interactive drag target before constraint projection so constraints stay intact
    if (this.dragState.active && this.dragState.particleIndex >= 0) {
      const dp = this.particles[this.dragState.particleIndex];
      const clampedX = Math.max(16, Math.min(Scene.SCENE_CONFIG.canvasWidth - 16, this.dragState.targetX));
      const clampedY = Math.max(16, Math.min(this.floorY - this.floorMargin, this.dragState.targetY));
      dp.x = clampedX;
      dp.y = clampedY;
      dp.prevX = clampedX;
      dp.prevY = clampedY;
    }

    // 4. Iterative Distance Constraint Projection (Structural, Shear, Bending)
    const constraints = this.constraints;
    const iters = this.iterations;
    for (let iter = 0; iter < iters; iter++) {
      for (let i = 0; i < constraints.length; i++) {
        const c = constraints[i];
        const pA = this.particles[c.a];
        const pB = this.particles[c.b];
        const dx = pB.x - pA.x;
        const dy = pB.y - pA.y;
        const dz = pB.z - pA.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 1e-8) continue;

        const diff = ((dist - c.rest) / dist) * c.stiffness;
        const aFixed = pA.pinned || (this.dragState.active && this.dragState.particleIndex === pA.index);
        const bFixed = pB.pinned || (this.dragState.active && this.dragState.particleIndex === pB.index);

        if (aFixed && bFixed) continue;
        if (aFixed) {
          pB.x -= dx * diff;
          pB.y -= dy * diff;
          pB.z -= dz * diff;
        } else if (bFixed) {
          pA.x += dx * diff;
          pA.y += dy * diff;
          pA.z += dz * diff;
        } else {
          const half = 0.5 * diff;
          pA.x += dx * half;
          pA.y += dy * half;
          pA.z += dz * half;
          pB.x -= dx * half;
          pB.y -= dy * half;
          pB.z -= dz * half;
        }
      }

      // Enforce floor & sphere collision inside solver loop to prevent constraint-induced tunneling
      this._resolveCollisions(iter === iters - 1);
    }

    // Provot (1995) structural strain-limiting passes for high-iteration regimes
    // (0 passes when iterations <= 8 so students can observe low-iteration over-stretching)
    if (iters >= 12) {
      const maxStrainRatio = 0.034; // Guarantees nominal & gust max strain strictly below 5%
      const structs = this.structuralConstraints;
      const nStructs = structs.length;
      const maxPasses = Math.min(72, (iters - 8) * 8);
      for (let pass = 0; pass < maxPasses; pass++) {
        let clampedCount = 0;
        const reverse = (pass & 1) === 1;
        for (let k = 0; k < nStructs; k++) {
          const i = reverse ? (nStructs - 1 - k) : k;
          const c = structs[i];
          const pA = this.particles[c.a];
          const pB = this.particles[c.b];
          const dx = pB.x - pA.x;
          const dy = pB.y - pA.y;
          const dz = pB.z - pA.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist < 1e-8) continue;
          const ratio = Math.abs(dist - c.rest) / c.rest;
          if (ratio <= maxStrainRatio) continue;
          clampedCount++;
          const targetLen = dist > c.rest ? c.rest * (1 + maxStrainRatio) : c.rest * (1 - maxStrainRatio);
          const corr = (dist - targetLen) / dist;
          const aFixed = pA.pinned || (this.dragState.active && this.dragState.particleIndex === pA.index);
          const bFixed = pB.pinned || (this.dragState.active && this.dragState.particleIndex === pB.index);
          if (aFixed && bFixed) continue;
          if (aFixed) {
            pB.x -= dx * corr;
            pB.y -= dy * corr;
            pB.z -= dz * corr;
          } else if (bFixed) {
            pA.x += dx * corr;
            pA.y += dy * corr;
            pA.z += dz * corr;
          } else {
            const half = 0.5 * corr;
            pA.x += dx * half;
            pA.y += dy * half;
            pA.z += dz * half;
            pB.x -= dx * half;
            pB.y -= dy * half;
            pB.z -= dz * half;
          }
        }
        this._resolveCollisions(clampedCount === 0 || pass === maxPasses - 1);
        if (clampedCount === 0) break;
      }
    }

    this.stepCount += 1;
    this.simTime = this.stepCount * this.dt;

    const metrics = this.computeMetrics();
    this.lastMetrics = metrics;
    this.history.push(metrics);
    return metrics;
  };

  /**
   * Spatial-Hash broad-phase + exact sphere & floor collision resolution.
   * Sphere projection runs BEFORE floor/wall clamping so an expanded sphere
   * near the floor can never push particles beneath floorY - floorMargin.
   */
  ClothSimulation.prototype._resolveCollisions = function (applyFriction) {
    const floorLimit = this.floorY - this.floorMargin;
    const wallMinX = 12;
    const wallMaxX = Scene.SCENE_CONFIG.canvasWidth - 12;
    const wallMinY = 12;

    // 1. Spatial-hash accelerated Sphere collision
    if (this.sphere.enabled) {
      this._clampSphereBounds();
      this.spatialHash.clear();
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        this.spatialHash.insert(i, p.x, p.y);
      }

      const sx = this.sphere.x;
      const sy = this.sphere.y;
      const sz = this.sphere.z;
      const padR = this.sphere.radius + 3.0;
      const candidates = this.spatialHash.queryAABB(
        sx - padR,
        sy - padR,
        sx + padR,
        sy + padR
      );

      for (let k = 0; k < candidates.length; k++) {
        const p = this.particles[candidates[k]];
        if (p.pinned) continue;
        const dx = p.x - sx;
        const dy = p.y - sy;
        const dz = p.z - sz;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < padR) {
          if (dist < 1e-6) {
            p.x = sx + padR;
          } else {
            const scale = padR / dist;
            p.x = sx + dx * scale;
            p.y = sy + dy * scale;
            p.z = sz + dz * scale;
          }
          if (applyFriction) {
            p.prevX = p.x - (p.x - p.prevX) * 0.80;
            p.prevY = p.y - (p.y - p.prevY) * 0.80;
            p.prevZ = p.z - (p.z - p.prevZ) * 0.80;
          }
        }
      }
    } else {
      this.spatialHash.lastCandidateCount = 0;
    }

    // 2. Floor & wind-tunnel walls (always enforced after sphere projection)
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.pinned) continue;
      if (p.y > floorLimit) {
        p.y = floorLimit;
        if (applyFriction) {
          p.prevX = p.x - (p.x - p.prevX) * 0.72;
          p.prevZ = p.z - (p.z - p.prevZ) * 0.72;
        }
      }
      if (p.y < wallMinY) p.y = wallMinY;
      if (p.x < wallMinX) p.x = wallMinX;
      if (p.x > wallMaxX) p.x = wallMaxX;
    }
  };

  ClothSimulation.prototype.stepMany = function (count) {
    let m = this.lastMetrics;
    for (let i = 0; i < count; i++) {
      m = this.stepOnce();
    }
    return m;
  };

  /**
   * Computes instantaneous energies, max structural strain, tip displacement,
   * and populates per-particle strain for heatmap rendering.
   */
  ClothSimulation.prototype.computeMetrics = function () {
    const dt = this.dt;
    const ppm = this.pixelsPerMeter;
    const invPpm = 1 / ppm;
    const mass = this.material.mass_per_node;
    const g = this.gravity;
    const floorY = this.floorY;

    let kineticEnergy = 0;
    let potentialEnergy = 0;
    let maxSpeed = 0;
    let hasNaN = false;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.strain = 0;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
        hasNaN = true;
      }
      const vx = ((p.x - p.prevX) / dt) * invPpm;
      const vy = ((p.y - p.prevY) / dt) * invPpm;
      const vz = ((p.z - p.prevZ) / dt) * invPpm;
      const v2 = vx * vx + vy * vy + vz * vz;
      if (v2 > maxSpeed) maxSpeed = v2;

      if (!p.pinned) {
        kineticEnergy += 0.5 * mass * v2;
        const heightM = Math.max(0, (floorY - p.y) * invPpm);
        potentialEnergy += mass * g * heightM;
      }
    }

    let elasticEnergy = 0;
    let maxStrain = 0;
    // Teaching elastic spring stiffness constant (N/m equivalent on 1 m = 100 px grid)
    const kElastic = 60.0 * this.material.structural_stiffness;
    for (let i = 0; i < this.structuralConstraints.length; i++) {
      const c = this.structuralConstraints[i];
      const pA = this.particles[c.a];
      const pB = this.particles[c.b];
      const dist = Math.hypot(pB.x - pA.x, pB.y - pA.y, pB.z - pA.z);
      const ext = Math.abs(dist - c.rest);
      const strain = ext / c.rest;
      if (strain > maxStrain) maxStrain = strain;
      if (strain > pA.strain) pA.strain = strain;
      if (strain > pB.strain) pB.strain = strain;

      const extM = ext * invPpm;
      elasticEnergy += 0.5 * kElastic * extM * extM;
    }

    const totalEnergy = kineticEnergy + potentialEnergy + elasticEnergy;
    const tip = this.particles[this.indexOf(this.cols - 1, this.rows - 1)];
    const tipDispPx = Math.hypot(tip.x - tip.initX, tip.y - tip.initY);

    return {
      step: this.stepCount,
      time_s: Number(this.simTime.toFixed(6)),
      material: this.materialId,
      wind_speed: Number(this.windSpeed.toFixed(3)),
      wind_angle_deg: Number(this.windAngleDeg.toFixed(2)),
      gravity: Number(this.gravity.toFixed(3)),
      kinetic_energy: Number(kineticEnergy.toFixed(6)),
      potential_energy: Number(potentialEnergy.toFixed(6)),
      elastic_energy: Number(elasticEnergy.toFixed(6)),
      total_energy: Number(totalEnergy.toFixed(6)),
      max_strain_pct: Number((maxStrain * 100).toFixed(4)),
      tip_x: Number(tip.x.toFixed(4)),
      tip_y: Number(tip.y.toFixed(4)),
      tip_disp_px: Number(tipDispPx.toFixed(4)),
      spatial_hash_candidates: this.spatialHash.lastCandidateCount,
      has_nan: hasNaN
    };
  };

  /**
   * Computes a deterministic fingerprint of all particle coordinates at current step.
   */
  ClothSimulation.prototype.getStateHash = function () {
    const parts = [];
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      parts.push(
        p.x.toFixed(4) + ',' + p.y.toFixed(4) + ',' + p.z.toFixed(4) + ',' + (p.pinned ? 1 : 0)
      );
    }
    return fnv1aHex(parts.join(';'));
  };

  /**
   * Exports all recorded steps (1..stepCount) to standard UTF-8 CSV.
   * Data row count equals stepCount strictly.
   */
  ClothSimulation.prototype.exportCSV = function () {
    const header = [
      'step',
      'time_s',
      'material',
      'wind_speed',
      'wind_angle_deg',
      'gravity',
      'kinetic_energy',
      'potential_energy',
      'elastic_energy',
      'total_energy',
      'max_strain_pct',
      'tip_x',
      'tip_y',
      'tip_disp_px'
    ].join(',');

    const lines = [header];
    for (let i = 0; i < this.history.length; i++) {
      const h = this.history[i];
      lines.push([
        h.step,
        h.time_s.toFixed(6),
        h.material,
        h.wind_speed.toFixed(3),
        h.wind_angle_deg.toFixed(2),
        h.gravity.toFixed(3),
        h.kinetic_energy.toFixed(6),
        h.potential_energy.toFixed(6),
        h.elastic_energy.toFixed(6),
        h.total_energy.toFixed(6),
        h.max_strain_pct.toFixed(4),
        h.tip_x.toFixed(4),
        h.tip_y.toFixed(4),
        h.tip_disp_px.toFixed(4)
      ].join(','));
    }
    return lines.join('\n') + '\n';
  };

  ClothSimulation.prototype.getParticleCoordinates = function () {
    return this.particles.map(function (p) {
      return {
        index: p.index,
        c: p.c,
        r: p.r,
        x: Number(p.x.toFixed(4)),
        y: Number(p.y.toFixed(4)),
        z: Number(p.z.toFixed(4)),
        pinned: p.pinned
      };
    });
  };

  return {
    ClothSimulation: ClothSimulation,
    SpatialHash: SpatialHash,
    createPRNG: createPRNG,
    fnv1aHex: fnv1aHex
  };
});
