/* ============================================================================
 * scene.js — Canonical Scene Geometry, Material Presets, Wind Profiles, Palette
 * Mirrors inputs/materials.json, inputs/wind.json, inputs/palette.json so the
 * reference app runs cleanly over file:// without fetch/CORS restrictions.
 * Parity with inputs/*.json is verified automatically by checks/coverage.mjs.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ClothLabScene = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCENE_CONFIG = {
    canvasWidth: 880,
    canvasHeight: 540,
    pixelsPerMeter: 100,
    floorY: 500,
    floorMargin: 2,
    cols: 21,
    rows: 13,
    restLength: 18,
    originX: 150,
    originY: 76,
    fixedDt: 1 / 120,
    defaultSeed: 13697,
    defaultIterations: 16,
    minIterations: 4,
    maxIterations: 24,
    spatialHashCellSize: 36,
    defaultMount: 'curtain',
    defaultMaterial: 'cotton',
    defaultWindProfile: 'tunnel_nominal',
    defaultSphere: {
      enabled: false,
      x: 430,
      y: 265,
      z: 0,
      radius: 52,
      minRadius: 28,
      maxRadius: 96
    }
  };

  const MATERIALS = [
    {
      id: 'silk',
      name: '丝绸 (Silk)',
      description: '轻质高垂坠织物：单位质量最轻、弯曲刚度最低、迎风起振最灵敏，相同风速下末端偏移最大。',
      mass_per_node: 0.45,
      structural_stiffness: 0.96,
      shear_stiffness: 0.42,
      bending_stiffness: 0.12,
      damping: 0.991,
      aerodynamic_drag: 1.35,
      areal_density_gsm_approx: 65,
      base_color: '#56B4E9',
      accent_color: '#0072B2'
    },
    {
      id: 'cotton',
      name: '棉布 (Cotton)',
      description: '均衡日常机织物：中等质量与中等剪切/弯曲刚度，呈自然垂坠波纹，风振幅度居中。',
      mass_per_node: 0.95,
      structural_stiffness: 0.98,
      shear_stiffness: 0.68,
      bending_stiffness: 0.40,
      damping: 0.986,
      aerodynamic_drag: 1.05,
      areal_density_gsm_approx: 180,
      base_color: '#E69F00',
      accent_color: '#A66A00'
    },
    {
      id: 'canvas',
      name: '帆布 (Canvas)',
      description: '高密厚重工业帆布：质量最大、结构与弯曲刚度最高、内阻尼最强，抗风形变明显小于丝绸与棉布。',
      mass_per_node: 1.90,
      structural_stiffness: 0.995,
      shear_stiffness: 0.88,
      bending_stiffness: 0.78,
      damping: 0.980,
      aerodynamic_drag: 0.80,
      areal_density_gsm_approx: 420,
      base_color: '#009E73',
      accent_color: '#00664B'
    }
  ];

  const WIND_PROFILES = [
    {
      id: 'calm',
      name: '无风静止 (Calm)',
      wind_speed: 0.0,
      wind_angle_deg: 0.0,
      gust_enabled: false,
      gust_amplitude: 0.0,
      gust_frequency_hz: 0.0,
      gravity: 9.81,
      description: '零风速自由垂坠阻尼基线，用于校验无风静止坐标误差与 600 步总能量单调衰减。'
    },
    {
      id: 'gentle_breeze',
      name: '轻风微拂 (Gentle Breeze)',
      wind_speed: 5.5,
      wind_angle_deg: -5.0,
      gust_enabled: false,
      gust_amplitude: 0.0,
      gust_frequency_hz: 0.0,
      gravity: 9.81,
      description: '低速层流风洞工况，突出丝绸起波而帆布近似稳态的起步阈值差异。'
    },
    {
      id: 'tunnel_nominal',
      name: '标称风洞 (Nominal Tunnel)',
      wind_speed: 10.0,
      wind_angle_deg: 0.0,
      gust_enabled: false,
      gust_amplitude: 0.0,
      gust_frequency_hz: 0.0,
      gravity: 9.81,
      description: '标准水平 10 m/s 教学对比工况，用于校验三种面料同风速下末端位移排序（丝绸 > 棉布 > 帆布）。'
    },
    {
      id: 'gusty_crosswind',
      name: '阵风侧吹 (Gusty Crosswind)',
      wind_speed: 13.5,
      wind_angle_deg: -18.0,
      gust_enabled: true,
      gust_amplitude: 3.2,
      gust_frequency_hz: 0.85,
      gravity: 9.81,
      description: '确定性周期+PRNG 阵风与上仰气流工况，展示剧烈拍打下的形变热力分布与约束稳定性。'
    }
  ];

  const PALETTE = {
    ui: {
      bg_page: '#F4F6F9',
      bg_panel: '#FFFFFF',
      bg_viewport: '#0F172A',
      bg_viewport_grid: '#1E293B',
      border_subtle: '#CBD5E1',
      text_primary: '#0F172A',
      text_secondary: '#334155',
      focus_ring: '#D55E00',
      pin_marker: '#D55E00',
      pin_stroke: '#FFFFFF',
      sphere_fill: '#64748B',
      sphere_highlight: '#E2E8F0',
      floor_line: '#94A3B8',
      wind_arrow: '#38BDF8'
    },
    curves: {
      total_energy: '#0072B2',
      kinetic_energy: '#E69F00',
      elastic_energy: '#CC79A7',
      max_strain: '#D55E00',
      tip_displacement: '#009E73'
    },
    strain_heatmap_stops: [
      { strain_pct: 0.0, color: '#0072B2', label: '0% 零拉伸' },
      { strain_pct: 1.5, color: '#56B4E9', label: '1.5% 低应变' },
      { strain_pct: 3.0, color: '#F0E442', label: '3.0% 中应变' },
      { strain_pct: 4.2, color: '#E69F00', label: '4.2% 高应变' },
      { strain_pct: 5.0, color: '#D55E00', label: '5.0% 警戒线' }
    ]
  };

  function getMaterialById(id) {
    return MATERIALS.find(function (m) { return m.id === id; }) || MATERIALS[1];
  }

  function getWindProfileById(id) {
    return WIND_PROFILES.find(function (w) { return w.id === id; }) || WIND_PROFILES[2];
  }

  return {
    SCENE_CONFIG: SCENE_CONFIG,
    MATERIALS: MATERIALS,
    WIND_PROFILES: WIND_PROFILES,
    PALETTE: PALETTE,
    getMaterialById: getMaterialById,
    getWindProfileById: getWindProfileById
  };
});
