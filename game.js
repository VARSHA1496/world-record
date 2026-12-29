(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const W = 1280;
  const H = 720;

  // Physics constants
  const GRAVITY = 1580;
  const MOVE_SPEED = 290;
  const ACCEL = 2200;
  const FRICTION = 2000;
  const JUMP_VELOCITY = -620;
  const COYOTE_TIME = 0.1;
  const JUMP_BUFFER = 0.12;

  // Input state
  const keys = {
    left: false,
    right: false,
    jumpPressed: false,
    jumpHeld: false,
  };

  window.addEventListener("keydown", (e) => {
    const code = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(code)) {
      e.preventDefault();
    }
    if (code === "ArrowLeft" || code === "KeyA") keys.left = true;
    if (code === "ArrowRight" || code === "KeyD") keys.right = true;
    if (code === "ArrowUp" || code === "KeyW" || code === "Space") {
      if (!keys.jumpHeld) keys.jumpPressed = true;
      keys.jumpHeld = true;
    }
    if (code === "KeyR") {
      if (currentLevel === 2) resetLevel2();
      else resetLevel();
    }
    if (code === "Digit1") switchLevel(1);
    if (code === "Digit2") switchLevel(2);
    if (code === "KeyL") spotlight.enabled = !spotlight.enabled;
    if (code === "KeyP" && !inMenu) togglePause();
    if (code === "Escape") showMainMenu();
    if (code === "Enter" && level1.completed && currentLevel === 1) switchLevel(2);
  });

  window.addEventListener("keyup", (e) => {
    const code = e.code;
    if (code === "ArrowLeft" || code === "KeyA") keys.left = false;
    if (code === "ArrowRight" || code === "KeyD") keys.right = false;
    if (code === "ArrowUp" || code === "KeyW" || code === "Space") keys.jumpHeld = false;
  });

  // Prevent stuck keys or lingering drags when switching browser tabs/windows (Phase 26)
  window.addEventListener("blur", () => {
    keys.left = false;
    keys.right = false;
    keys.jumpHeld = false;
    keys.jumpPressed = false;
    if (metronome.draggingNode) {
      metronome.draggingNode = null;
      canvas.style.cursor = "default";
    }
  });

  // Scene geometry: solid stone ground + tiered jade platforms
  const groundPlatforms = [
    { x: 0, y: 616, w: W, h: 104, type: "stone_terrace" },
  ];

  const jadePlatforms = [
    { x: 110, y: 520, w: 180, h: 28 },
    { x: 345, y: 452, w: 195, h: 28 },
    { x: 330, y: 318, w: 170, h: 28 },
    { x: 960, y: 465, w: 190, h: 28 },
    { x: 1030, y: 188, w: 210, h: 28 },
  ];

  // Jade Tablet Metronome Assembly (two connected nodes driving moving platforms)
  const metronome = {
    x: 28,
    y: 22,
    w: 292,
    h: 158,
    draggingNode: null,
    hoveredNode: null,
    nodes: [
      {
        id: "A",
        label: "HORZ",
        cx: 102,
        pivotY: 146,
        rodLen: 92,
        weightPos: 0.45, // 0 = slow (top), 1 = fast (bottom)
        minPeriod: 2.0,
        maxPeriod: 6.2,
        period: 4.1,
        bpm: 58,
        phase: 0,
        accent: "#7ee8c7",
        beatPulse: 0,
      },
      {
        id: "B",
        label: "VERT",
        cx: 246,
        pivotY: 146,
        rodLen: 92,
        weightPos: 0.55,
        minPeriod: 2.0,
        maxPeriod: 6.2,
        period: 3.7,
        bpm: 65,
        phase: Math.PI * 0.5,
        accent: "#f0d79a",
        beatPulse: 0,
      },
    ],
  };

  function syncNodeTempo(node) {
    // Higher weightPos (lower on the rod, like a physical metronome) = faster tempo
    node.period = node.maxPeriod - node.weightPos * (node.maxPeriod - node.minPeriod);
    node.bpm = Math.round(240 / node.period);
  }
  for (const n of metronome.nodes) syncNodeTempo(n);

  function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  }

  function getWeightCoords(node) {
    const angle = Math.sin(node.phase) * 0.46;
    const dist = 24 + node.weightPos * (node.rodLen - 34);
    return {
      angle,
      x: node.cx + Math.sin(angle) * dist,
      y: node.pivotY - Math.cos(angle) * dist,
    };
  }

  function hitTestNodeWeight(mx, my) {
    for (const node of metronome.nodes) {
      const wc = getWeightCoords(node);
      const dx = mx - wc.x;
      const dy = my - wc.y;
      if (dx * dx + dy * dy <= 24 * 24) return node;
    }
    return null;
  }

  function updateWeightFromMouse(node, my) {
    const minY = node.pivotY - (node.rodLen - 10);
    const maxY = node.pivotY - 24;
    const clamped = Math.max(minY, Math.min(maxY, my));
    node.weightPos = (clamped - minY) / (maxY - minY);
    syncNodeTempo(node);
    if (typeof level1 !== "undefined") {
      level1.draggedWeight = true;
    }
  }

  canvas.addEventListener("mousedown", (e) => {
    const { x, y } = getCanvasCoords(e);
    const hit = hitTestNodeWeight(x, y);
    if (hit) {
      metronome.draggingNode = hit;
      updateWeightFromMouse(hit, y);
      canvas.style.cursor = "grabbing";
    }
  });

  window.addEventListener("mousemove", (e) => {
    const { x, y } = getCanvasCoords(e);
    if (metronome.draggingNode) {
      updateWeightFromMouse(metronome.draggingNode, y);
      return;
    }
    const hit = hitTestNodeWeight(x, y);
    metronome.hoveredNode = hit;
    canvas.style.cursor = hit ? "grab" : "default";
  });

  window.addEventListener("mouseup", () => {
    if (metronome.draggingNode) {
      metronome.draggingNode = null;
      canvas.style.cursor = metronome.hoveredNode ? "grab" : "default";
    }
  });

  // Moving jade platforms with smooth sinusoidal travel synchronized to metronome nodes
  const movingPlatforms = [
    {
      id: "h-lower",
      nodeIndex: 0,
      x: 590,
      y: 392,
      prevX: 590,
      prevY: 392,
      w: 165,
      h: 28,
      baseX: 600,
      baseY: 392,
      axis: "x",
      range: 115,
      phaseOffset: 0,
      progress: 0,
      pauseGlow: 0,
    },
    {
      id: "v-mid",
      nodeIndex: 1,
      x: 830,
      y: 325,
      prevX: 830,
      prevY: 325,
      w: 155,
      h: 28,
      baseX: 835,
      baseY: 300,
      axis: "y",
      range: 86,
      phaseOffset: 0,
      progress: 0,
      pauseGlow: 0,
    },
    {
      id: "h-upper",
      nodeIndex: 0,
      x: 550,
      y: 235,
      prevX: 550,
      prevY: 235,
      w: 185,
      h: 28,
      baseX: 595,
      baseY: 232,
      axis: "x",
      range: 95,
      phaseOffset: Math.PI,
      progress: 0,
      pauseGlow: 0,
    },
  ];

  const solidPlatforms = [
    ...groundPlatforms,
    ...jadePlatforms.map((p) => ({ ...p, type: "jade" })),
    ...movingPlatforms.map((p) => Object.assign(p, { type: "moving_jade" })),
  ];

  // Ambient particles (blossom petals & landing dust)
  const petals = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 53) % W,
    y: (i * 89) % (H - 80),
    r: 2.5 + (i % 4) * 0.8,
    vx: 18 + (i % 5) * 6,
    vy: 16 + (i % 3) * 8,
    phase: i * 0.7,
    rot: i * 0.4,
  }));

  const dustParticles = [];
  const MAX_DUST = 80;

  function spawnDust(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      if (dustParticles.length >= MAX_DUST) dustParticles.shift();
      dustParticles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y - 2,
        vx: (Math.random() - 0.5) * 90,
        vy: -20 - Math.random() * 55,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        r: 2 + Math.random() * 3.5,
      });
    }
  }

  // Player state
  const player = {
    x: 90,
    y: 556,
    w: 30,
    h: 52,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkTime: 0,
    scaleX: 1,
    scaleY: 1,
    ridingPlatform: null,
  };

  // Level 1 state (introductory single-screen puzzle, no cracking stone counterweights)
  const level1 = {
    name: "Level 1 · Imperial Terrace",
    crackingCounterweights: 0,
    draggedWeight: false,
    cadencesMatched: false,
    completed: false,
    gateX: 1135,
    gateY: 188,
    gateGlow: 0,
    targets: [
      { min: 0.62, max: 0.84 }, // Node A target zone (faster horizontal rhythm)
      { min: 0.22, max: 0.44 }, // Node B target zone (slower vertical lift)
    ],
  };

  function isNodeMatched(idx) {
    const pos = metronome.nodes[idx].weightPos;
    const t = level1.targets[idx];
    return pos >= t.min && pos <= t.max;
  }

  // Phase 14: Collectible jade crystals & resonance chimes
  const collectibles = [
    { x: 195, y: 486, kind: "crystal", collected: false, value: 100 },
    { x: 440, y: 418, kind: "crystal", collected: false, value: 100 },
    { x: 415, y: 282, kind: "chime", collected: false, value: 150 },
    { x: 1055, y: 430, kind: "crystal", collected: false, value: 100 },
    { x: 645, y: 198, kind: "chime", collected: false, value: 150 },
  ];
  const floatingTexts = [];
  let totalScore = 0;
  let levelElapsed = 0;
  let lastPuzzleBonus = 0;
  let lastSpeedBonus = 0;

  function resetCollectibles() {
    for (const c of collectibles) c.collected = false;
    floatingTexts.length = 0;
    levelElapsed = 0;
    lastPuzzleBonus = 0;
    lastSpeedBonus = 0;
  }

  function playPickupChime(kind) {
    if (!audioCtx || !musicPlaying) return;
    const freq = kind === "chime" ? 880 : 659.25;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.12);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  // Phase 16: Ancient temple guardians, dangerous floor sections, and falling stone hazards
  const templeGuardian = {
    x: 620,
    y: 576,
    w: 32,
    h: 40,
    minX: 465,
    maxX: 790,
    speed: 92,
    dir: 1,
  };

  const hazardFloors = [
    { x: 205, y: 608, w: 66, h: 10, cycle: 4.5, phase: 0, state: "safe" },
    { x: 960, y: 608, w: 66, h: 10, cycle: 4.5, phase: 2.2, state: "safe" },
  ];

  const fallingStones = [
    { x: 350, y: -40, w: 26, h: 26, state: "idle", timer: 1.5, vy: 0 },
    { x: 860, y: -40, w: 26, h: 26, state: "idle", timer: 3.4, vy: 0 },
  ];

  function damagePlayer() {
    screenShake = 9;
    spawnDust(player.x + player.w / 2, player.y + player.h / 2, 12);
    if (typeof playStoneCrack === "function") playStoneCrack(false);
    resetPlayer();
  }

  // Phase 24: Achievement System
  const achievements = {
    perfect_sync: { title: "Perfect Synchronization", desc: "Harmonized both metronome nodes", unlocked: false },
    crystal_collector: { title: "Crystal Collector", desc: "Gathered all 5 jade crystals & chimes", unlocked: false },
    terrace_awakened: { title: "Terrace Awakened", desc: "Completed Level 1", unlocked: false },
    temple_master: { title: "Temple Master", desc: "Completed Level 2", unlocked: false },
  };
  let achievementToast = null;

  function unlockAchievement(key) {
    const a = achievements[key];
    if (!a || a.unlocked) return;
    a.unlocked = true;
    achievementToast = { title: a.title, desc: a.desc, timer: 3.4 };
    playPickupChime("chime");
  }

  function resetLevel() {
    level1.completed = false;
    resetCollectibles();
    resetPlayer();
  }

  function resetPlayer() {
    player.x = 90;
    player.y = 556;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.onGround = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.scaleX = 1;
    player.scaleY = 1;
    player.ridingPlatform = null;
    spawnDust(player.x + player.w / 2, player.y + player.h, 8);
  }

  let currentLevel = 1;
  let level2Unlocked = false;
  let paused = false;
  let screenShake = 0;

  const SAVE_KEY = "jade_temple_save_v1";
  function saveProgress() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ level2Unlocked, totalScore }));
    } catch (_) {}
  }
  function loadProgress() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && typeof data.level2Unlocked === "boolean") level2Unlocked = data.level2Unlocked;
      if (data && typeof data.totalScore === "number") totalScore = data.totalScore;
    } catch (_) {}
  }

  function updateLevelSelectButtons() {
    const l2Btn = document.getElementById("btnPlayL2");
    if (!l2Btn) return;
    l2Btn.disabled = !level2Unlocked;
    l2Btn.textContent = level2Unlocked
      ? "Level 2 · Final Sanctum"
      : "Level 2 · Locked (Clear L1)";
  }

  // Level 2 cracking stone counterweights (now moving & synchronized to metronome)
  const crackingBlocks = [
    { x: 255, y: 470, prevX: 255, prevY: 470, baseX: 255, baseY: 470, axis: "x", range: 48, nodeIndex: 0, phaseOffset: 0.4, w: 72, h: 28, cracks: 0, maxCracks: 3, progress: 0, collapsed: false, shake: 0 },
    { x: 525, y: 342, prevX: 525, prevY: 342, baseX: 525, baseY: 342, axis: "y", range: 36, nodeIndex: 1, phaseOffset: 1.2, w: 76, h: 28, cracks: 0, maxCracks: 3, progress: 0, collapsed: false, shake: 0 },
    { x: 760, y: 274, prevX: 760, prevY: 274, baseX: 760, baseY: 274, axis: "x", range: 52, nodeIndex: 0, phaseOffset: 2.1, w: 72, h: 28, cracks: 0, maxCracks: 3, progress: 0, collapsed: false, shake: 0 },
  ];

  // Offscreen darkness overlay & rotating spotlight cone (Phase 6)
  const lightCanvas = document.createElement("canvas");
  lightCanvas.width = W;
  lightCanvas.height = H;
  const lightCtx = lightCanvas.getContext("2d");

  const spotlight = {
    enabled: false, // Auto-enabled on Level 2; toggleable with L
    originX: 640,
    originY: 0,
    angle: Math.PI * 0.5,
    sweepAmp: 0.68,
    sweepSpeed: 0.72,
    spread: 0.28,
    length: 880,
  };

  // Level 2 extra moving platforms with distinct cadences
  const level2ExtraPlatforms = [
    {
      id: "l2-fast-h",
      nodeIndex: 0,
      x: 420,
      y: 506,
      prevX: 420,
      prevY: 506,
      w: 130,
      h: 26,
      baseX: 460,
      baseY: 506,
      axis: "x",
      range: 110,
      phaseOffset: Math.PI * 0.65,
      speedMult: 1.45,
      progress: 0,
      pauseGlow: 0,
      type: "moving_jade",
    },
    {
      id: "l2-slow-v",
      nodeIndex: 1,
      x: 935,
      y: 350,
      prevX: 935,
      prevY: 350,
      w: 120,
      h: 26,
      baseX: 935,
      baseY: 355,
      axis: "y",
      range: 105,
      phaseOffset: Math.PI * 1.1,
      speedMult: 0.8,
      progress: 0,
      pauseGlow: 0,
      type: "moving_jade",
    },
  ];

  const level2 = {
    completed: false,
    failed: false,
    shiftTimer: 0,
    shiftInterval: 7.0,
    shiftCount: 0,
    rubble: [],
  };

  function getActiveMovingPlatforms() {
    return currentLevel === 2 ? [...movingPlatforms, ...level2ExtraPlatforms] : movingPlatforms;
  }

  function getActiveCrackingBlocks() {
    return currentLevel === 2 ? crackingBlocks.filter((b) => !b.collapsed) : [];
  }

  // Phase 11: Advanced jade platform types (disappearing, rotating, floating, figure-8)
  const advancedPlatforms = [
    {
      id: "phantom-jade",
      kind: "disappearing",
      x: 205,
      y: 382,
      prevX: 205,
      prevY: 382,
      w: 108,
      h: 24,
      cyclePeriod: 5.0,
      phase: 0,
      solid: true,
      alpha: 1,
    },
    {
      id: "floating-jade",
      kind: "floating",
      x: 725,
      y: 505,
      prevX: 725,
      prevY: 505,
      baseX: 725,
      baseY: 505,
      w: 112,
      h: 24,
      bobAmp: 18,
      bobSpeed: 2.1,
      driftAmp: 24,
      driftSpeed: 1.05,
    },
    {
      id: "rotating-jade",
      kind: "rotating",
      x: 425,
      y: 196,
      prevX: 425,
      prevY: 196,
      w: 116,
      h: 24,
      angle: 0,
      tiltAmp: 0.14,
      tiltSpeed: 1.7,
    },
    {
      id: "orbit-jade",
      kind: "orbit",
      x: 1015,
      y: 315,
      prevX: 1015,
      prevY: 315,
      baseX: 1015,
      baseY: 315,
      w: 96,
      h: 22,
      rx: 42,
      ry: 24,
      speed: 1.35,
    },
  ];

  function getActiveSolidPlatforms() {
    const advSolid = advancedPlatforms
      .filter((p) => (p.kind === "disappearing" ? p.solid : true))
      .map((p) => Object.assign(p, { type: "advanced_jade" }));
    return [
      ...groundPlatforms,
      ...jadePlatforms.map((p) => ({ ...p, type: "jade" })),
      ...getActiveMovingPlatforms().map((p) => Object.assign(p, { type: "moving_jade" })),
      ...getActiveCrackingBlocks().map((b) => Object.assign(b, { type: "cracking_stone" })),
      ...advSolid,
    ];
  }

  // Shockwaves created when a stone counterweight collapses
  const shockwaves = [];

  function triggerCollapseShockwave(bx, by) {
    shockwaves.push({ x: bx, y: by, r: 10, maxR: 170, alpha: 1 });
    // Affect nearby intact cracking stone counterweights (chain-reaction stress)
    for (const other of crackingBlocks) {
      if (other.collapsed) continue;
      const dist = Math.hypot(other.x + other.w / 2 - bx, other.y + other.h / 2 - by);
      if (dist < 280) {
        other.progress = Math.min(other.maxCracks - 0.05, other.progress + 0.35);
        other.shake = 1;
      }
    }
  }

  const MAX_RUBBLE = 90;

  function spawnRubble(x, y, w, h, count = 10) {
    for (let i = 0; i < count; i++) {
      if (level2.rubble.length >= MAX_RUBBLE) level2.rubble.shift();
      level2.rubble.push({
        x: x + Math.random() * w,
        y: y + Math.random() * h,
        vx: (Math.random() - 0.5) * 140,
        vy: -60 - Math.random() * 90,
        size: 4 + Math.random() * 5,
        life: 0.9 + Math.random() * 0.4,
      });
    }
  }

  function resetLevel2() {
    level2.completed = false;
    level2.failed = false;
    level2.shiftTimer = 0;
    level2.shiftCount = 0;
    level2.rubble = [];
    for (const b of crackingBlocks) {
      b.cracks = 0;
      b.progress = 0;
      b.collapsed = false;
      b.shake = 0;
      b.x = b.baseX;
      b.y = b.baseY;
      b.prevX = b.baseX;
      b.prevY = b.baseY;
    }
    resetCollectibles();
    resetPlayer();
  }

  function switchLevel(lvl) {
    currentLevel = lvl;
    level1.completed = false;
    level2.completed = false;
    if (lvl === 2) {
      spotlight.enabled = true;
      level1.targets = [
        { min: 0.55, max: 0.75 },
        { min: 0.35, max: 0.55 },
      ];
      resetLevel2();
    } else {
      spotlight.enabled = false;
      level1.targets = [
        { min: 0.62, max: 0.84 },
        { min: 0.22, max: 0.44 },
      ];
      resetLevel();
    }
  }

  // Update simulation
  function update(dt, time) {
    screenShake = Math.max(0, screenShake - dt * 20);

    if (level1.completed || level2.completed || level2.failed) {
      return;
    }

    if (!inMenu) levelElapsed += dt;

    // Level 2 shifting metronome tempos (periodic target shift + gentle tempo drift)
    if (currentLevel === 2 && !level2.completed) {
      level2.shiftTimer += dt;
      if (level2.shiftTimer >= level2.shiftInterval) {
        level2.shiftTimer = 0;
        level2.shiftCount += 1;
        const aCenter = 0.28 + ((level2.shiftCount * 0.37) % 0.52);
        const bCenter = 0.25 + ((level2.shiftCount * 0.29) % 0.55);
        level1.targets = [
          { min: Math.max(0.08, aCenter - 0.11), max: Math.min(0.92, aCenter + 0.11) },
          { min: Math.max(0.08, bCenter - 0.11), max: Math.min(0.92, bCenter + 0.11) },
        ];
        // Subtle nudge on pendulum weights to force re-timing
        for (const n of metronome.nodes) {
          n.weightPos = Math.max(0.08, Math.min(0.92, n.weightPos + (Math.random() - 0.5) * 0.14));
          syncNodeTempo(n);
        }
        screenShake = 3;
      }
    }

    // Advance jade tablet metronome nodes continuously so tempo changes never jump platforms
    for (const node of metronome.nodes) {
      const prevSin = Math.sin(node.phase);
      node.phase += ((Math.PI * 2) / node.period) * dt;
      const curSin = Math.sin(node.phase);
      if (Math.sign(prevSin) !== Math.sign(curSin)) {
        node.beatPulse = 1;
        if (typeof playMetronomeTick === "function") {
          playMetronomeTick(node.id === "A" ? 660 : 520);
        }
      } else {
        node.beatPulse = Math.max(0, node.beatPulse - dt * 2.8);
      }
    }

    // Update moving platforms synchronized to their linked metronome node
    const activeMoving = getActiveMovingPlatforms();
    for (const mp of activeMoving) {
      mp.prevX = mp.x;
      mp.prevY = mp.y;
      const node = metronome.nodes[mp.nodeIndex];
      const mult = mp.speedMult || 1;
      const wave = Math.sin(node.phase * mult + mp.phaseOffset);
      mp.progress = (wave + 1) * 0.5;
      // Glow brightest near reversal endpoints (cadence cue)
      mp.pauseGlow = Math.pow(Math.abs(wave), 6);
      if (mp.axis === "x") {
        mp.x = mp.baseX + wave * mp.range;
        mp.y = mp.baseY;
      } else {
        mp.x = mp.baseX;
        mp.y = mp.baseY + wave * mp.range;
      }
    }

    // Update Phase 11 advanced jade platforms (disappearing, floating, rotating, orbit)
    for (const ap of advancedPlatforms) {
      ap.prevX = ap.x;
      ap.prevY = ap.y;
      if (ap.kind === "disappearing") {
        const t = ((time + ap.phase) % ap.cyclePeriod) / ap.cyclePeriod;
        if (t < 0.6) {
          ap.solid = true;
          ap.alpha = 1;
        } else if (t < 0.78) {
          ap.solid = true;
          ap.alpha = 0.45 + Math.sin(time * 24) * 0.35;
        } else {
          ap.solid = false;
          ap.alpha = 0.14;
        }
      } else if (ap.kind === "floating") {
        ap.x = ap.baseX + Math.sin(time * ap.driftSpeed) * ap.driftAmp;
        ap.y = ap.baseY + Math.sin(time * ap.bobSpeed) * ap.bobAmp;
      } else if (ap.kind === "rotating") {
        ap.angle = Math.sin(time * ap.tiltSpeed) * ap.tiltAmp;
      } else if (ap.kind === "orbit") {
        // Figure-8 / elliptical movement pattern
        ap.x = ap.baseX + Math.sin(time * ap.speed) * ap.rx;
        ap.y = ap.baseY + Math.sin(time * ap.speed * 2) * ap.ry;
      }
    }

    // Rotate spotlight cone smoothly across the terrace
    spotlight.angle = Math.PI * 0.5 + Math.sin(time * spotlight.sweepSpeed) * spotlight.sweepAmp;

    // Update Level 2 moving cracking stone counterweights
    if (currentLevel === 2) {
      for (const b of crackingBlocks) {
        if (b.collapsed) continue;
        b.prevX = b.x;
        b.prevY = b.y;
        const node = metronome.nodes[b.nodeIndex];
        const wave = Math.sin(node.phase + b.phaseOffset);
        if (b.axis === "x") b.x = b.baseX + wave * b.range;
        else b.y = b.baseY + wave * b.range;

        const standingOn =
          player.onGround &&
          player.ridingPlatform === b;
        // Progressive cracking: slow ambient pressure + fast cracking when stood upon
        const rate = standingOn ? 0.95 : 0.04;
        b.progress += rate * dt;
        b.shake = standingOn ? 1 : Math.max(0, b.shake - dt * 4);
        const newStage = Math.min(b.maxCracks, Math.floor(b.progress));
        if (newStage > b.cracks) {
          b.cracks = newStage;
          spawnRubble(b.x, b.y, b.w, b.h, newStage === b.maxCracks ? 16 : 6);
          if (typeof playStoneCrack === "function") {
            playStoneCrack(newStage >= b.maxCracks);
          }
          if (b.cracks >= b.maxCracks) {
            b.collapsed = true;
            screenShake = 10;
            triggerCollapseShockwave(b.x + b.w / 2, b.y + b.h / 2);
            if (player.ridingPlatform === b) {
              player.ridingPlatform = null;
              player.onGround = false;
            }
          }
        }
      }

      for (let i = level2.rubble.length - 1; i >= 0; i--) {
        const r = level2.rubble[i];
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.vy += 420 * dt;
        r.life -= dt;
        if (r.life <= 0) level2.rubble.splice(i, 1);
      }

      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.r += 320 * dt;
        sw.alpha = Math.max(0, 1 - sw.r / sw.maxR);
        if (sw.r >= sw.maxR) shockwaves.splice(i, 1);
      }

      // Lose condition: all cracking stone counterweights collapsed before clearing Level 2
      if (!level2.completed && crackingBlocks.every((b) => b.collapsed)) {
        level2.failed = true;
      }
    }

    // Carry player with the moving platform they are standing on
    if (player.onGround && player.ridingPlatform) {
      const rp = player.ridingPlatform;
      player.x += rp.x - rp.prevX;
      player.y += rp.y - rp.prevY;
    }

    // Horizontal movement
    const inputDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (inputDir !== 0) {
      player.vx += inputDir * ACCEL * dt;
      if (Math.abs(player.vx) > MOVE_SPEED) {
        player.vx = Math.sign(player.vx) * MOVE_SPEED;
      }
      player.facing = inputDir;
      if (player.onGround) {
        player.walkTime += dt * 10;
      }
    } else {
      const decel = FRICTION * dt;
      if (Math.abs(player.vx) <= decel) {
        player.vx = 0;
      } else {
        player.vx -= Math.sign(player.vx) * decel;
      }
    }

    // Jump buffering & coyote time
    if (keys.jumpPressed) {
      player.jumpBufferTimer = JUMP_BUFFER;
      keys.jumpPressed = false;
    } else {
      player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
    }

    if (player.onGround) {
      player.coyoteTimer = COYOTE_TIME;
    } else {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    }

    if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
      player.vy = JUMP_VELOCITY;
      player.onGround = false;
      player.ridingPlatform = null;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.scaleX = 0.84;
      player.scaleY = 1.18;
      spawnDust(player.x + player.w / 2, player.y + player.h, 7);
    }

    // Variable jump height (short hop when jump is released early)
    if (!keys.jumpHeld && player.vy < -220) {
      player.vy += GRAVITY * 1.1 * dt;
    }

    // Gravity (slightly stronger on fall for crisp platforming)
    const gravScale = player.vy > 0 ? 1.15 : 1.0;
    player.vy = Math.min(player.vy + GRAVITY * gravScale * dt, 980);

    // Move horizontally & clamp to canvas
    player.x += player.vx * dt;
    if (player.x < 12) {
      player.x = 12;
      player.vx = 0;
    } else if (player.x + player.w > W - 12) {
      player.x = W - 12 - player.w;
      player.vx = 0;
    }

    // Move vertically & resolve platform collisions
    const prevBottom = player.y + player.h;
    const wasOnGround = player.onGround;
    player.y += player.vy * dt;
    player.onGround = false;
    player.ridingPlatform = null;

    for (const plat of getActiveSolidPlatforms()) {
      const overlapX = player.x + player.w > plat.x + 2 && player.x < plat.x + plat.w - 2;
      if (!overlapX) continue;

      if (plat.type === "stone_terrace") {
        if (player.y + player.h >= plat.y) {
          player.y = plat.y - player.h;
          if (!wasOnGround && player.vy > 180) {
            player.scaleX = 1.16;
            player.scaleY = 0.84;
            spawnDust(player.x + player.w / 2, plat.y, 8);
          }
          player.vy = 0;
          player.onGround = true;
        }
      } else {
        // Static, moving jade, and cracking stone platforms behave as crisp top-solid ledges
        const prevPlatTop = plat.prevY !== undefined ? plat.prevY : plat.y;
        const landed =
          player.vy >= 0 &&
          prevBottom <= prevPlatTop + 12 &&
          player.y + player.h >= plat.y;
        if (landed) {
          player.y = plat.y - player.h;
          if (!wasOnGround && player.vy > 140) {
            player.scaleX = 1.14;
            player.scaleY = 0.86;
            spawnDust(player.x + player.w / 2, plat.y, 6);
          }
          player.vy = 0;
          player.onGround = true;
          if (plat.type === "moving_jade" || plat.type === "cracking_stone" || plat.type === "advanced_jade") {
            player.ridingPlatform = plat;
          }
        }
      }
    }

    // Recover squash & stretch smoothly
    player.scaleX += (1 - player.scaleX) * Math.min(1, dt * 14);
    player.scaleY += (1 - player.scaleY) * Math.min(1, dt * 14);

    // Update Phase 16 hazards (active in Level 2)
    if (currentLevel === 2) {
      // Patrol temple guardian
      templeGuardian.x += templeGuardian.speed * templeGuardian.dir * dt;
      if (templeGuardian.x <= templeGuardian.minX) {
        templeGuardian.x = templeGuardian.minX;
        templeGuardian.dir = 1;
      } else if (templeGuardian.x + templeGuardian.w >= templeGuardian.maxX) {
        templeGuardian.x = templeGuardian.maxX - templeGuardian.w;
        templeGuardian.dir = -1;
      }

      // Guardian collision
      if (
        player.x + player.w > templeGuardian.x + 4 &&
        player.x < templeGuardian.x + templeGuardian.w - 4 &&
        player.y + player.h > templeGuardian.y + 4 &&
        player.y < templeGuardian.y + templeGuardian.h - 4
      ) {
        damagePlayer();
      }

      // Dangerous floor sections (safe -> warn -> active)
      for (const hf of hazardFloors) {
        const t = ((time + hf.phase) % hf.cycle) / hf.cycle;
        hf.state = t < 0.5 ? "safe" : t < 0.72 ? "warn" : "active";
        if (
          hf.state === "active" &&
          player.x + player.w > hf.x + 4 &&
          player.x < hf.x + hf.w - 4 &&
          player.y + player.h >= hf.y
        ) {
          damagePlayer();
        }
      }

      // Falling stone hazards (idle -> warn -> fall)
      for (const fs of fallingStones) {
        if (fs.state === "idle") {
          fs.timer -= dt;
          if (fs.timer <= 0) {
            fs.state = "warn";
            fs.timer = 1.1;
          }
        } else if (fs.state === "warn") {
          fs.timer -= dt;
          if (fs.timer <= 0) {
            fs.state = "fall";
            fs.y = -30;
            fs.vy = 140;
          }
        } else if (fs.state === "fall") {
          fs.vy += 680 * dt;
          fs.y += fs.vy * dt;
          if (
            player.x + player.w > fs.x + 2 &&
            player.x < fs.x + fs.w - 2 &&
            player.y + player.h > fs.y + 2 &&
            player.y < fs.y + fs.h - 2
          ) {
            damagePlayer();
            fs.state = "idle";
            fs.timer = 2.8;
          } else if (fs.y > 616) {
            spawnDust(fs.x + fs.w / 2, 616, 8);
            fs.state = "idle";
            fs.timer = 2.5 + Math.random() * 1.5;
          }
        }
      }
    }

    if (achievementToast) {
      achievementToast.timer -= dt;
      if (achievementToast.timer <= 0) achievementToast = null;
    }

    // Collect jade crystals & resonance chimes
    const pcx = player.x + player.w / 2;
    const pcy = player.y + player.h / 2;
    for (const c of collectibles) {
      if (c.collected) continue;
      if (Math.hypot(pcx - c.x, pcy - c.y) < 30) {
        c.collected = true;
        totalScore += c.value;
        playPickupChime(c.kind);
        spawnDust(c.x, c.y, 7);
        floatingTexts.push({
          x: c.x,
          y: c.y - 10,
          text: c.kind === "chime" ? `+${c.value} CHIME` : `+${c.value}`,
          color: c.kind === "chime" ? "#f0d79a" : "#7ee8c7",
          life: 1.0,
        });
      }
      if (collectibles.every((col) => col.collected)) {
        unlockAchievement("crystal_collector");
      }
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 34 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    // Check Level 1 cadence matching & Moon Gate completion
    const matchedA = isNodeMatched(0);
    const matchedB = isNodeMatched(1);
    level1.cadencesMatched = matchedA && matchedB;
    if (level1.cadencesMatched) unlockAchievement("perfect_sync");
    level1.gateGlow += ((level1.cadencesMatched ? 1 : 0.15) - level1.gateGlow) * Math.min(1, dt * 4);

    if (level1.cadencesMatched) {
      const px = player.x + player.w / 2;
      const py = player.y + player.h / 2;
      if (Math.hypot(px - level1.gateX, py - (level1.gateY - 52)) < 48) {
        if (currentLevel === 1 && !level1.completed) {
          level1.completed = true;
          level2Unlocked = true;
          saveProgress();
          updateLevelSelectButtons();
          unlockAchievement("terrace_awakened");
          lastPuzzleBonus = 500;
          lastSpeedBonus = Math.max(0, Math.round((60 - levelElapsed) * 10));
          totalScore += lastPuzzleBonus + lastSpeedBonus;
          spawnDust(level1.gateX, level1.gateY - 20, 14);
        } else if (currentLevel === 2 && !level2.completed) {
          level2.completed = true;
          unlockAchievement("temple_master");
          lastPuzzleBonus = 1000;
          lastSpeedBonus = Math.max(0, Math.round((75 - levelElapsed) * 12));
          totalScore += lastPuzzleBonus + lastSpeedBonus;
          spawnDust(level1.gateX, level1.gateY - 20, 20);
        }
      }
    }

    // Update drifting blossom petals
    for (const p of petals) {
      p.x += (p.vx + Math.sin(time * 0.9 + p.phase) * 14) * dt;
      p.y += p.vy * dt;
      p.rot += dt * 1.4;
      if (p.x > W + 16) p.x = -12;
      if (p.y > 616) {
        p.y = -12;
        p.x = (p.x + 173) % W;
      }
    }

    // Update dust particles
    for (let i = dustParticles.length - 1; i >= 0; i--) {
      const d = dustParticles[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 80 * dt;
      d.life -= dt;
      if (d.life <= 0) dustParticles.splice(i, 1);
    }
  }

  // Cached sky gradient (Phase 25 performance optimization)
  const skyGradient = ctx.createLinearGradient(0, 0, 0, H);
  skyGradient.addColorStop(0, "#1d3d37");
  skyGradient.addColorStop(0.32, "#39645a");
  skyGradient.addColorStop(0.62, "#87a994");
  skyGradient.addColorStop(0.84, "#e6c99b");
  skyGradient.addColorStop(1, "#c8a274");

  // Drawing helpers
  function drawSkyAndMountains(time) {
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, W, H);

    // Warm morning sun glow
    const sunX = 960;
    const sunY = 178;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 220);
    sunGlow.addColorStop(0, "rgba(255, 244, 210, 0.95)");
    sunGlow.addColorStop(0.28, "rgba(248, 219, 158, 0.45)");
    sunGlow.addColorStop(1, "rgba(248, 219, 158, 0)");
    ctx.fillStyle = sunGlow;
    ctx.fillRect(sunX - 240, sunY - 240, 480, 480);

    // Distant misty clouds
    ctx.fillStyle = "rgba(245, 240, 225, 0.2)";
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 360 + time * (8 + i * 2)) % (W + 280)) - 140;
      const cy = 95 + (i % 2) * 58;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 110, 22, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 55, cy - 10, 70, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Far mountains
    ctx.fillStyle = "rgba(38, 72, 65, 0.45)";
    ctx.beginPath();
    ctx.moveTo(0, 520);
    ctx.lineTo(140, 310);
    ctx.lineTo(290, 410);
    ctx.lineTo(480, 265);
    ctx.lineTo(680, 390);
    ctx.lineTo(860, 290);
    ctx.lineTo(1060, 385);
    ctx.lineTo(1280, 275);
    ctx.lineTo(1280, 620);
    ctx.lineTo(0, 620);
    ctx.closePath();
    ctx.fill();

    // Mid mountains
    ctx.fillStyle = "rgba(28, 58, 52, 0.65)";
    ctx.beginPath();
    ctx.moveTo(0, 540);
    ctx.lineTo(180, 390);
    ctx.lineTo(390, 465);
    ctx.lineTo(610, 360);
    ctx.lineTo(840, 455);
    ctx.lineTo(1090, 370);
    ctx.lineTo(1280, 450);
    ctx.lineTo(1280, 620);
    ctx.lineTo(0, 620);
    ctx.closePath();
    ctx.fill();
  }

  function drawPagoda(cx, baseY, scale = 1) {
    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(scale, scale);

    // Base plinth
    ctx.fillStyle = "#5c6a63";
    ctx.fillRect(-70, -14, 140, 14);
    ctx.fillStyle = "#48544e";
    ctx.fillRect(-82, -4, 164, 8);

    // 3 tiered pagoda stories
    const tiers = [
      { w: 96, h: 48, y: -62, roofW: 158 },
      { w: 74, h: 40, y: -110, roofW: 128 },
      { w: 54, h: 34, y: -152, roofW: 100 },
    ];

    for (const t of tiers) {
      // Walls
      ctx.fillStyle = "#7c2d23";
      ctx.fillRect(-t.w / 2, t.y, t.w, t.h);
      ctx.fillStyle = "#e8d2a2";
      ctx.fillRect(-t.w / 2 + 10, t.y + 8, t.w - 20, t.h - 14);
      // Window lattice
      ctx.strokeStyle = "#6c271f";
      ctx.lineWidth = 2;
      ctx.strokeRect(-t.w / 2 + 10, t.y + 8, t.w - 20, t.h - 14);
      ctx.beginPath();
      ctx.moveTo(0, t.y + 8);
      ctx.lineTo(0, t.y + t.h - 6);
      ctx.stroke();

      // Curved traditional eaves
      ctx.fillStyle = "#1f4d43";
      ctx.beginPath();
      ctx.moveTo(-t.roofW / 2, t.y + 4);
      ctx.quadraticCurveTo(-t.roofW / 2 + 16, t.y - 6, 0, t.y - 24);
      ctx.quadraticCurveTo(t.roofW / 2 - 16, t.y - 6, t.roofW / 2, t.y + 4);
      ctx.quadraticCurveTo(t.roofW / 2 - 20, t.y + 10, t.roofW / 2 - 28, t.y + 6);
      ctx.lineTo(-t.roofW / 2 + 28, t.y + 6);
      ctx.quadraticCurveTo(-t.roofW / 2 + 20, t.y + 10, -t.roofW / 2, t.y + 4);
      ctx.closePath();
      ctx.fill();

      // Gold ridge accent
      ctx.strokeStyle = "#d9b468";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-t.roofW / 2 + 6, t.y + 4);
      ctx.lineTo(t.roofW / 2 - 6, t.y + 4);
      ctx.stroke();
    }

    // Spire
    ctx.fillStyle = "#d9b468";
    ctx.fillRect(-3, -210, 6, 40);
    ctx.beginPath();
    ctx.arc(0, -212, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawWaterfallAndMist(time) {
    // Cascading mountain waterfall feeding the imperial terrace pond
    const wx = 588;
    const wy = 390;
    const ww = 76;
    const wh = 232;

    const wfGrad = ctx.createLinearGradient(wx, wy, wx + ww, wy);
    wfGrad.addColorStop(0, "rgba(120, 210, 200, 0.22)");
    wfGrad.addColorStop(0.5, "rgba(195, 245, 238, 0.42)");
    wfGrad.addColorStop(1, "rgba(120, 210, 200, 0.22)");
    ctx.fillStyle = wfGrad;
    ctx.fillRect(wx, wy, ww, wh);

    // Animated falling water streaks
    ctx.strokeStyle = "rgba(235, 255, 250, 0.5)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const sx = wx + 8 + i * 12;
      const offset = (time * 130 + i * 47) % wh;
      ctx.beginPath();
      ctx.moveTo(sx, wy + offset);
      ctx.lineTo(sx, wy + Math.min(wh, offset + 34));
      ctx.stroke();
    }

    // Soft rising mist puffs at base of waterfall
    for (let i = 0; i < 4; i++) {
      const mx = wx + 12 + i * 18 + Math.sin(time * 1.4 + i) * 8;
      const my = 612 - ((time * 14 + i * 12) % 24);
      const mr = 14 + Math.sin(time * 1.8 + i) * 4;
      ctx.fillStyle = "rgba(220, 245, 238, 0.2)";
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTemplePavilion(cx, baseY, scale = 1) {
    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(scale, scale);

    // Stone base
    ctx.fillStyle = "#5c6a63";
    ctx.fillRect(-62, -10, 124, 10);

    // Red lacquered pillars
    ctx.fillStyle = "#8a3226";
    ctx.fillRect(-46, -64, 8, 54);
    ctx.fillRect(38, -64, 8, 54);
    ctx.fillRect(-16, -64, 6, 54);
    ctx.fillRect(10, -64, 6, 54);

    // Warm inner sanctuary glow
    ctx.fillStyle = "rgba(255, 212, 130, 0.18)";
    ctx.fillRect(-40, -58, 80, 48);

    // Sweeping curved pavilion roof
    ctx.fillStyle = "#1f4d43";
    ctx.beginPath();
    ctx.moveTo(-82, -62);
    ctx.quadraticCurveTo(-52, -74, 0, -98);
    ctx.quadraticCurveTo(52, -74, 82, -62);
    ctx.quadraticCurveTo(60, -56, 48, -60);
    ctx.lineTo(-48, -60);
    ctx.quadraticCurveTo(-60, -56, -82, -62);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#d9b468";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-76, -62);
    ctx.lineTo(76, -62);
    ctx.stroke();

    // Hanging red lantern under eaves
    ctx.fillStyle = "#c93b2b";
    ctx.beginPath();
    ctx.ellipse(0, -48, 6, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f7d47c";
    ctx.fillRect(-2, -41, 4, 3);

    ctx.restore();
  }

  function drawAncientStatue(x, baseY) {
    ctx.save();
    ctx.translate(x, baseY);

    // Pedestal
    ctx.fillStyle = "#6c7870";
    ctx.fillRect(-18, -12, 36, 12);
    ctx.fillStyle = "#87948b";
    ctx.fillRect(-14, -18, 28, 6);

    // Guardian stone lion silhouette
    ctx.fillStyle = "#7a857e";
    ctx.beginPath();
    ctx.roundRect(-11, -40, 22, 22, 6);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -46, 10, 0, Math.PI * 2);
    ctx.fill();

    // Subtle carved brow/mane highlight
    ctx.strokeStyle = "#9aa69e";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -46, 7, Math.PI, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawFloatingPaperLantern(x, baseY, phase, time) {
    const bob = Math.sin(time * 1.4 + phase) * 8;
    const drift = Math.cos(time * 0.8 + phase) * 6;
    const lx = x + drift;
    const ly = baseY + bob;

    ctx.save();
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 26);
    glow.addColorStop(0, "rgba(255, 200, 110, 0.55)");
    glow.addColorStop(1, "rgba(255, 160, 70, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#d14b36";
    ctx.beginPath();
    ctx.ellipse(lx, ly, 7, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd98a";
    ctx.fillRect(lx - 3, ly + 8, 6, 3);
    ctx.restore();
  }

  function drawBackgroundArchitecture(time = 0) {
    // Cascading waterfall behind terrace balustrade
    drawWaterfallAndMist(time);

    // Distant imperial pagoda on left ridge & pavilion on right ridge
    drawPagoda(235, 535, 0.92);
    drawTemplePavilion(980, 554, 0.95);

    // Distant garden wall & stone balustrade behind lower courtyard
    ctx.fillStyle = "#7a857e";
    ctx.fillRect(0, 560, W, 56);

    // Top coping stone
    ctx.fillStyle = "#a3ada6";
    ctx.fillRect(0, 554, W, 9);

    // Carved balustrade panels
    for (let x = 20; x < W; x += 68) {
      ctx.fillStyle = "#5f6b64";
      ctx.fillRect(x, 568, 48, 34);
      ctx.strokeStyle = "#8f9a92";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 4, 572, 40, 26);

      // Post finial
      ctx.fillStyle = "#95a198";
      ctx.fillRect(x - 12, 548, 12, 66);
    }

    // Moon Gate / Shrine Archway on upper-right jade terrace
    drawMoonGate(1135, 188);
  }

  function drawMoonGate(cx, baseY) {
    ctx.save();
    ctx.translate(cx, baseY);

    // Inner jade shrine glow (intensifies when Level 1 cadences are matched)
    const glowStrength = 0.25 + level1.gateGlow * 0.55;
    const glow = ctx.createRadialGradient(0, -64, 10, 0, -64, 86);
    glow.addColorStop(0, `rgba(116, 232, 188, ${glowStrength})`);
    glow.addColorStop(1, "rgba(116, 232, 188, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -64, 86, 0, Math.PI * 2);
    ctx.fill();

    // Stone arch wall
    ctx.fillStyle = "#6c7971";
    ctx.beginPath();
    ctx.arc(0, -64, 62, 0, Math.PI * 2);
    ctx.fill();

    // Cutout opening (sky/light tint)
    ctx.fillStyle = "rgba(232, 248, 236, 0.25)";
    ctx.beginPath();
    ctx.arc(0, -60, 44, 0, Math.PI * 2);
    ctx.fill();

    // Gold circular trim
    ctx.strokeStyle = "#d9b468";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -60, 45, 0, Math.PI * 2);
    ctx.stroke();

    // Pillars & curved lintel
    ctx.fillStyle = "#8a3226";
    ctx.fillRect(-58, -110, 10, 110);
    ctx.fillRect(48, -110, 10, 110);

    ctx.fillStyle = "#1f4d43";
    ctx.beginPath();
    ctx.moveTo(-78, -108);
    ctx.quadraticCurveTo(0, -138, 78, -108);
    ctx.lineTo(66, -98);
    ctx.quadraticCurveTo(0, -116, -66, -98);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#d9b468";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  function drawBamboo(x, baseY, height, swayPhase, time) {
    // Stronger wind sway in Level 2 storm vs gentle breeze in Level 1
    const windMult = currentLevel === 2 ? 2.4 : 1.0;
    const sway = Math.sin(time * (currentLevel === 2 ? 2.4 : 1.1) + swayPhase) * 6 * windMult;
    ctx.save();
    ctx.strokeStyle = "#3f7d55";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + sway * 0.5, baseY - height * 0.5, x + sway, baseY - height);
    ctx.stroke();

    // Bamboo nodes
    ctx.strokeStyle = "#89b88b";
    ctx.lineWidth = 2;
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      const nx = x + sway * t * t;
      const ny = baseY - height * t;
      ctx.beginPath();
      ctx.moveTo(nx - 4, ny);
      ctx.lineTo(nx + 4, ny);
      ctx.stroke();
    }

    // Bamboo leaf clusters
    ctx.fillStyle = "#4e9664";
    for (let i = 3; i <= 6; i++) {
      const t = i / 6;
      const lx = x + sway * t * t;
      const ly = baseY - height * t;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(lx + dir * 14, ly - 3, 14, 3.5, dir * -0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawBlossomTree(x, baseY) {
    ctx.save();
    // Trunk
    ctx.strokeStyle = "#4a332a";
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x - 18, baseY - 60, x + 6, baseY - 120);
    ctx.stroke();

    // Branches
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x - 6, baseY - 76);
    ctx.lineTo(x - 56, baseY - 128);
    ctx.moveTo(x + 2, baseY - 94);
    ctx.lineTo(x + 62, baseY - 136);
    ctx.stroke();

    // Blossom canopy
    const puffs = [
      { ox: -52, oy: -132, r: 34, c: "#f2c6ce" },
      { ox: -16, oy: -148, r: 42, c: "#f7dce0" },
      { ox: 28, oy: -142, r: 38, c: "#efc0c9" },
      { ox: 64, oy: -128, r: 32, c: "#f7d5dc" },
      { ox: 8, oy: -124, r: 30, c: "#e8b3be" },
    ];
    for (const p of puffs) {
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(x + p.ox, baseY + p.oy, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStoneLantern(x, baseY, time) {
    const flicker = 0.85 + Math.sin(time * 5.2 + x * 0.1) * 0.15;
    ctx.save();
    ctx.translate(x, baseY);

    // Base & pedestal
    ctx.fillStyle = "#69756e";
    ctx.fillRect(-16, -8, 32, 8);
    ctx.fillStyle = "#7b877f";
    ctx.fillRect(-8, -36, 16, 28);
    ctx.fillStyle = "#69756e";
    ctx.fillRect(-14, -42, 28, 6);

    // Light box
    ctx.fillStyle = "#4d5751";
    ctx.fillRect(-11, -60, 22, 18);

    // Warm lantern flame
    const glow = ctx.createRadialGradient(0, -51, 2, 0, -51, 36);
    glow.addColorStop(0, `rgba(255, 224, 140, ${0.75 * flicker})`);
    glow.addColorStop(1, "rgba(255, 190, 90, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -51, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 232, 160, ${flicker})`;
    ctx.fillRect(-6, -56, 12, 10);

    // Curved roof cap
    ctx.fillStyle = "#5c6861";
    ctx.beginPath();
    ctx.moveTo(-22, -59);
    ctx.quadraticCurveTo(0, -76, 22, -59);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -72, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawStoneTerraceGround(time) {
    // Main ground slab
    const g = ctx.createLinearGradient(0, 616, 0, H);
    g.addColorStop(0, "#7f8c83");
    g.addColorStop(0.18, "#606c65");
    g.addColorStop(1, "#39443e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 616, W, 104);

    // Stone pathway top edge highlight
    ctx.fillStyle = "#b7c2b9";
    ctx.fillRect(0, 616, W, 5);

    // Stepping stone tiles
    for (let x = 0; x < W; x += 80) {
      ctx.strokeStyle = "rgba(35, 45, 40, 0.45)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, 622, 76, 36);
      ctx.strokeRect(x - 38, 660, 76, 42);
    }

    // Koi pond recess in lower-center garden
    const px = 450;
    const py = 626;
    const pw = 360;
    const ph = 52;
    const pondGrad = ctx.createLinearGradient(px, py, px, py + ph);
    pondGrad.addColorStop(0, "#1c6b66");
    pondGrad.addColorStop(1, "#104242");
    ctx.fillStyle = pondGrad;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 14);
    ctx.fill();

    // Pond stone border
    ctx.strokeStyle = "#95a198";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Animated water ripples
    ctx.strokeStyle = "rgba(180, 240, 225, 0.28)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const rx = px + 80 + i * 105;
      const ry = py + 26;
      const r = 10 + ((time * 12 + i * 9) % 24);
      ctx.beginPath();
      ctx.ellipse(rx, ry, r, r * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Lily pads
    ctx.fillStyle = "#3f8c5f";
    for (const lp of [
      { x: px + 55, y: py + 32, r: 10 },
      { x: px + 295, y: py + 24, r: 12 },
      { x: px + 185, y: py + 38, r: 9 },
    ]) {
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, lp.r, 0.2, Math.PI * 1.9);
      ctx.lineTo(lp.x, lp.y);
      ctx.closePath();
      ctx.fill();
    }

    // Animated swimming koi fish inside the pond
    for (let i = 0; i < 2; i++) {
      const fx = px + 90 + ((time * (26 + i * 10) + i * 140) % 210);
      const fy = py + 18 + i * 18 + Math.sin(time * 2.5 + i) * 3;
      ctx.fillStyle = i === 0 ? "#f28444" : "#f7f3e8";
      ctx.beginPath();
      ctx.ellipse(fx, fy, 8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fx - 7, fy);
      ctx.lineTo(fx - 13, fy - 4);
      ctx.lineTo(fx - 13, fy + 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawMovingPlatformTracks() {
    ctx.save();
    for (const mp of getActiveMovingPlatforms()) {
      const cx = mp.baseX + mp.w / 2;
      const cy = mp.baseY + mp.h / 2;
      const x1 = mp.axis === "x" ? cx - mp.range : cx;
      const y1 = mp.axis === "x" ? cy : cy - mp.range;
      const x2 = mp.axis === "x" ? cx + mp.range : cx;
      const y2 = mp.axis === "x" ? cy : cy + mp.range;

      // Dashed stone/gold track rail
      ctx.strokeStyle = "rgba(217, 180, 104, 0.35)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Endpoint cadence markers (glow brighter when platform reverses)
      for (const pt of [
        { x: x1, y: y1 },
        { x: x2, y: y2 },
      ]) {
        ctx.fillStyle = `rgba(240, 215, 154, ${0.4 + mp.pauseGlow * 0.5})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.5 + mp.pauseGlow * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawJadePlatforms(time) {
    drawMovingPlatformTracks();
    const sheen = (Math.sin(time * 1.8) + 1) * 0.5;
    const allJade = [...jadePlatforms, ...getActiveMovingPlatforms()];
    for (const p of allJade) {
      const isMoving = p.axis !== undefined;

      // Soft ambient emerald glow halo under each jade platform (Phase 18)
      ctx.save();
      ctx.fillStyle = isMoving
        ? `rgba(100, 235, 195, ${0.12 + sheen * 0.08})`
        : `rgba(80, 210, 170, ${0.08 + sheen * 0.05})`;
      ctx.beginPath();
      ctx.roundRect(p.x - 5, p.y - 4, p.w + 10, p.h + 10, 10);
      ctx.fill();
      ctx.restore();

      // Soft drop shadow
      ctx.fillStyle = "rgba(10, 25, 20, 0.28)";
      ctx.beginPath();
      ctx.roundRect(p.x + 4, p.y + 6, p.w, p.h, 7);
      ctx.fill();

      // Main translucent-feel jade slab (slightly brighter teal for moving slabs)
      const jg = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
      jg.addColorStop(0, isMoving ? "#7ee8c7" : "#6ad1ab");
      jg.addColorStop(0.35, isMoving ? "#35b592" : "#2f9e79");
      jg.addColorStop(1, isMoving ? "#1b6b58" : "#185c48");
      ctx.fillStyle = jg;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 6);
      ctx.fill();

      // Top polished highlight
      ctx.fillStyle = `rgba(215, 255, 238, ${0.38 + sheen * 0.16})`;
      ctx.fillRect(p.x + 6, p.y + 3, p.w - 12, 4);

      // Gold imperial trim (pulses subtly on cadence reversal)
      ctx.strokeStyle = isMoving
        ? `rgba(240, 215, 154, ${0.8 + p.pauseGlow * 0.2})`
        : "#d9b468";
      ctx.lineWidth = isMoving ? 2.5 : 2;
      ctx.beginPath();
      ctx.roundRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2, 6);
      ctx.stroke();

      if (isMoving) {
        // Timing & cadence bar along bottom edge of moving platform
        const node = metronome.nodes[p.nodeIndex];
        const barW = p.w - 42;
        const barX = p.x + 28;
        const barY = p.y + p.h - 7;
        ctx.fillStyle = "rgba(12, 32, 26, 0.55)";
        ctx.fillRect(barX, barY, barW, 3);
        ctx.fillStyle = node.accent;
        ctx.fillRect(barX, barY, barW * p.progress, 3);
        // Moving phase pip
        ctx.beginPath();
        ctx.arc(barX + barW * p.progress, barY + 1.5, 3, 0, Math.PI * 2);
        ctx.fill();

        // Linked metronome node badge (A or B)
        ctx.fillStyle = "rgba(12, 32, 26, 0.72)";
        ctx.beginPath();
        ctx.arc(p.x + 14, p.y + p.h / 2, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = node.accent;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = node.accent;
        ctx.font = "bold 9px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(node.id, p.x + 14, p.y + p.h / 2 + 0.5);
      } else {
        // Subtle carved diamond emblem in center for static platforms
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2 + 1;
        ctx.fillStyle = "rgba(240, 215, 154, 0.6)";
        ctx.beginPath();
        ctx.moveTo(cx, cy - 5);
        ctx.lineTo(cx + 6, cy);
        ctx.lineTo(cx, cy + 5);
        ctx.lineTo(cx - 6, cy);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // Phase 19: Light rain droplets for Level 2 stormy sanctum mood
  const rainDrops = Array.from({ length: 65 }, (_, i) => ({
    x: (i * 37) % W,
    y: (i * 53) % H,
    len: 12 + (i % 4) * 5,
    speed: 420 + (i % 5) * 45,
  }));

  function drawWeatherAndFog(time) {
    if (currentLevel === 2) {
      // Cool stormy twilight tint & layered atmospheric fog
      ctx.fillStyle = "rgba(10, 24, 34, 0.24)";
      ctx.fillRect(0, 0, W, H);

      const fog = ctx.createLinearGradient(0, 420, 0, H);
      fog.addColorStop(0, "rgba(140, 185, 185, 0)");
      fog.addColorStop(1, "rgba(130, 175, 175, 0.2)");
      ctx.fillStyle = fog;
      ctx.fillRect(0, 420, W, H - 420);

      // Slanted light rain streaks
      ctx.strokeStyle = "rgba(200, 232, 240, 0.28)";
      ctx.lineWidth = 1.2;
      for (const r of rainDrops) {
        const rx = (r.x + time * -140 + W * 20) % W;
        const ry = (r.y + time * r.speed) % H;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + r.len);
        ctx.stroke();
      }
    } else {
      // Level 1 warm morning valley mist
      const mist = ctx.createLinearGradient(0, 480, 0, H);
      mist.addColorStop(0, "rgba(245, 225, 185, 0)");
      mist.addColorStop(1, "rgba(245, 225, 185, 0.14)");
      ctx.fillStyle = mist;
      ctx.fillRect(0, 480, W, H - 480);
    }
  }

  function drawPetalsAndDust() {
    // Drifting blossom petals
    for (const p of petals) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = "rgba(248, 210, 218, 0.85)";
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.4, p.r * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Jump/land dust puffs
    for (const d of dustParticles) {
      const alpha = Math.max(0, d.life / d.maxLife);
      ctx.fillStyle = `rgba(225, 235, 222, ${alpha * 0.65})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(time) {
    const cx = player.x + player.w / 2;
    const bottom = player.y + player.h;
    const speed = Math.abs(player.vx);

    // Determine smooth animation state: idle, walk, run, jump, fall, land
    let state = "idle";
    if (!player.onGround) {
      state = player.vy < 0 ? "jump" : "fall";
    } else if (player.scaleY < 0.92) {
      state = "land";
    } else if (speed > 195) {
      state = "run";
    } else if (speed > 15) {
      state = "walk";
    }

    const strideRate = state === "run" ? 1.35 : 0.95;
    const stride = state === "run" || state === "walk" ? Math.sin(player.walkTime * strideRate) : 0;
    const bob =
      state === "run"
        ? Math.abs(Math.sin(player.walkTime * strideRate)) * -5
        : state === "walk"
        ? Math.abs(Math.sin(player.walkTime * strideRate)) * -3
        : state === "land"
        ? 3.5
        : Math.sin(time * 2.8) * -1.4;
    const lean = state === "run" ? 0.14 : state === "walk" ? 0.06 : state === "jump" ? -0.05 : state === "fall" ? 0.05 : 0;
    const legSwing =
      state === "jump"
        ? -0.35
        : state === "fall"
        ? 0.28
        : stride * (state === "run" ? 0.65 : 0.38);

    ctx.save();
    ctx.translate(cx, bottom);
    ctx.scale(player.facing * player.scaleX, player.scaleY);

    // Dynamic warm lighting aura around player (Phase 18)
    const aura = ctx.createRadialGradient(0, -28 + bob, 4, 0, -28 + bob, 46);
    aura.addColorStop(0, "rgba(255, 240, 195, 0.22)");
    aura.addColorStop(1, "rgba(255, 240, 195, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -28 + bob, 46, 0, Math.PI * 2);
    ctx.fill();

    // Contact shadow (fades slightly when jumping high)
    ctx.fillStyle = player.onGround ? "rgba(0, 0, 0, 0.28)" : "rgba(0, 0, 0, 0.12)";
    ctx.beginPath();
    ctx.ellipse(0, 0, state === "land" ? 19 : 15, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(lean);

    // Articulated back leg & boot
    ctx.save();
    ctx.translate(-3, -14 + bob);
    ctx.rotate(-legSwing);
    ctx.fillStyle = "#263632";
    ctx.fillRect(-3.5, 0, 7, 11);
    ctx.fillStyle = "#3b2c22";
    ctx.fillRect(-3.5, 9, 9, 5);
    ctx.restore();

    // Articulated front leg & boot
    ctx.save();
    ctx.translate(3, -14 + bob);
    ctx.rotate(legSwing);
    ctx.fillStyle = "#2d403b";
    ctx.fillRect(-3.5, 0, 7, 11);
    ctx.fillStyle = "#4a3629";
    ctx.fillRect(-3.5, 9, 9, 5);
    ctx.restore();

    // Flowing crimson waist sash & tail
    const sashLift = state === "fall" ? -10 : state === "jump" ? 6 : 0;
    const sashWave = Math.sin(time * (state === "run" ? 12 : 6.5) + player.walkTime) * 5;
    ctx.fillStyle = "#b83a2d";
    ctx.beginPath();
    ctx.moveTo(-6, -24 + bob);
    ctx.quadraticCurveTo(-20, -18 + sashWave + sashLift + bob, -26 - speed * 0.03, -8 + sashLift + bob);
    ctx.lineTo(-19 - speed * 0.02, -4 + sashLift + bob);
    ctx.quadraticCurveTo(-13, -14 + sashWave + bob, -2, -20 + bob);
    ctx.closePath();
    ctx.fill();

    // Layered explorer robe / tunic
    ctx.fillStyle = "#eef0e6";
    ctx.beginPath();
    ctx.moveTo(-12, -8 + bob);
    ctx.lineTo(-9, -34 + bob);
    ctx.lineTo(9, -34 + bob);
    ctx.lineTo(13, -8 + bob);
    ctx.closePath();
    ctx.fill();

    // Embroidered jade lapel & gold hem
    ctx.fillStyle = "#2b8a6b";
    ctx.fillRect(-10, -24 + bob, 20, 6);
    ctx.fillStyle = "#d9b468";
    ctx.fillRect(-10, -19 + bob, 20, 2);
    ctx.fillRect(-12, -10 + bob, 24, 2);

    // Explorer satchel on back
    ctx.fillStyle = "#7a5230";
    ctx.fillRect(-12, -29 + bob, 7, 10);
    ctx.fillStyle = "#d9b468";
    ctx.fillRect(-11, -25 + bob, 5, 2);

    // Swinging front arm & sleeve
    ctx.save();
    ctx.translate(4, -30 + bob);
    ctx.rotate(-legSwing * 0.8 + (state === "jump" ? -0.9 : state === "fall" ? -0.5 : 0));
    ctx.fillStyle = "#e2e6d8";
    ctx.fillRect(-3.5, 0, 7, 12);
    ctx.fillStyle = "#2b8a6b";
    ctx.fillRect(-3.5, 9, 7, 3);
    ctx.restore();

    // Head
    ctx.fillStyle = "#f2cfb0";
    ctx.beginPath();
    ctx.arc(0, -40 + bob, 8.5, 0, Math.PI * 2);
    ctx.fill();

    // Dark hair & braid
    ctx.fillStyle = "#1f1d1c";
    ctx.beginPath();
    ctx.arc(-2, -42 + bob, 8, Math.PI * 0.7, Math.PI * 1.9);
    ctx.fill();

    // Eye (focused expression)
    ctx.fillStyle = "#222";
    ctx.beginPath();
    ctx.arc(3.5, -40.5 + bob, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Traditional bamboo conical hat with gold finial
    ctx.fillStyle = "#c9a45c";
    ctx.beginPath();
    ctx.moveTo(-21, -44 + bob);
    ctx.quadraticCurveTo(0, -63 + bob, 21, -44 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#8a682f";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Gold hat finial
    ctx.fillStyle = "#f0d79a";
    ctx.beginPath();
    ctx.arc(0, -54 + bob, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawJadeTabletMetronome() {
    const m = metronome;
    ctx.save();

    // Carved jade tablet backing
    const bg = ctx.createLinearGradient(m.x, m.y, m.x, m.y + m.h);
    bg.addColorStop(0, "rgba(16, 46, 38, 0.92)");
    bg.addColorStop(1, "rgba(10, 28, 23, 0.94)");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(m.x, m.y, m.w, m.h, 10);
    ctx.fill();

    // Gold border trim
    ctx.strokeStyle = "#d9b468";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Tablet title
    ctx.fillStyle = "#f0d79a";
    ctx.font = "bold 11px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("JADE METRONOME · DRAG WEIGHTS", m.x + m.w / 2, m.y + 8);

    // Connecting glowing conduit between the two nodes (turns bright jade when synced)
    const n0 = m.nodes[0];
    const n1 = m.nodes[1];
    const synced = isNodeMatched(0) && isNodeMatched(1);
    ctx.strokeStyle = synced ? "#7ee8c7" : "rgba(126, 232, 199, 0.35)";
    ctx.lineWidth = synced ? 4.5 : 3;
    ctx.beginPath();
    ctx.moveTo(n0.cx, n0.pivotY);
    ctx.lineTo(n1.cx, n1.pivotY);
    ctx.stroke();

    // Synchronization success indicator badge on conduit
    if (synced) {
      const mx = (n0.cx + n1.cx) / 2;
      const my = n0.pivotY - 12;
      ctx.fillStyle = "rgba(18, 68, 54, 0.96)";
      ctx.beginPath();
      ctx.roundRect(mx - 34, my - 9, 68, 17, 8);
      ctx.fill();
      ctx.strokeStyle = "#7ee8c7";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = "#c8ffeb";
      ctx.font = "bold 9px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("SYNCED ✓", mx, my);
    }

    // Draw each metronome node & pendulum
    for (let i = 0; i < m.nodes.length; i++) {
      const node = m.nodes[i];
      const matched = isNodeMatched(i);
      const target = level1.targets[i];
      const angle = Math.sin(node.phase) * 0.46;
      const wc = getWeightCoords(node);
      const active = m.draggingNode === node || m.hoveredNode === node;

      // Vertical target cadence zone indicator beside the pendulum
      const minY = node.pivotY - (node.rodLen - 10);
      const maxY = node.pivotY - 24;
      const tTop = minY + target.min * (maxY - minY);
      const tBot = minY + target.max * (maxY - minY);
      const guideX = node.cx + (i === 0 ? -42 : 42);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(guideX, minY);
      ctx.lineTo(guideX, maxY);
      ctx.stroke();
      ctx.strokeStyle = matched ? "#7ee8c7" : "#f0d79a";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(guideX, tTop);
      ctx.lineTo(guideX, tBot);
      ctx.stroke();

      // Multiple pendulum weight notch positions (5 tick marks along rod)
      ctx.strokeStyle = "rgba(240, 215, 154, 0.45)";
      ctx.lineWidth = 1.2;
      for (let k = 0; k < 5; k++) {
        const ny = minY + (k / 4) * (maxY - minY);
        ctx.beginPath();
        ctx.moveTo(guideX - 5, ny);
        ctx.lineTo(guideX + 5, ny);
        ctx.stroke();
      }

      // Arc track behind pendulum
      ctx.strokeStyle = "rgba(217, 180, 104, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(node.cx, node.pivotY, node.rodLen, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5);
      ctx.stroke();

      // Pendulum rod
      ctx.strokeStyle = node.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(node.cx, node.pivotY);
      ctx.lineTo(
        node.cx + Math.sin(angle) * node.rodLen,
        node.pivotY - Math.cos(angle) * node.rodLen
      );
      ctx.stroke();

      // Beat pulse ring at pivot node
      if (node.beatPulse > 0.01) {
        ctx.strokeStyle = node.accent;
        ctx.globalAlpha = node.beatPulse * 0.65;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(node.cx, node.pivotY, 8 + (1 - node.beatPulse) * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Pivot hub
      ctx.fillStyle = "#16382f";
      ctx.beginPath();
      ctx.arc(node.cx, node.pivotY, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = node.accent;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Draggable pendulum counterweight
      ctx.save();
      ctx.translate(wc.x, wc.y);
      ctx.rotate(angle);
      if (active) {
        ctx.shadowColor = node.accent;
        ctx.shadowBlur = 12;
      }
      ctx.fillStyle = active ? "#f7e6b7" : "#d9b468";
      ctx.strokeStyle = "#18362e";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-11, -7);
      ctx.lineTo(11, -7);
      ctx.lineTo(8, 8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Node label & live BPM readout
      ctx.fillStyle = node.accent;
      ctx.font = "bold 10px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(`${node.id} · ${node.label}`, node.cx, m.y + 26);

      ctx.fillStyle = "#eef5ee";
      ctx.font = "11px ui-monospace, monospace";
      const zoneLabel = node.weightPos < 0.34 ? "SLOW" : node.weightPos < 0.67 ? "MED" : "FAST";
      const zoneColor = zoneLabel === "SLOW" ? "#7cd4e2" : zoneLabel === "MED" ? "#f0d79a" : "#ff9b7a";
      ctx.fillText(`${node.bpm} BPM`, node.cx - 16, node.pivotY + 12);
      ctx.fillStyle = zoneColor;
      ctx.font = "bold 9px ui-monospace, monospace";
      ctx.fillText(zoneLabel, node.cx + 26, node.pivotY + 13);
    }

    ctx.restore();
  }

  // Phase 20: Puzzle Challenge & Hint System
  function getDynamicHint() {
    if (levelElapsed < 10 || level1.completed || level2.completed || level2.failed) return "";
    if (!isNodeMatched(0)) {
      const dir = metronome.nodes[0].weightPos < level1.targets[0].min ? "DOWN" : "UP";
      return `Hint: Drag weight A ${dir} into the gold zone`;
    }
    if (!isNodeMatched(1)) {
      const dir = metronome.nodes[1].weightPos < level1.targets[1].min ? "DOWN" : "UP";
      return `Hint: Drag weight B ${dir} into the gold zone`;
    }
    return "Hint: Both synced! Jump up to the Moon Gate →";
  }

  function drawChallengeHintBanner() {
    const hint = getDynamicHint();
    if (!hint || inMenu) return;
    ctx.save();
    const bw = 340;
    const bx = W / 2 - bw / 2;
    const by = 22;
    ctx.fillStyle = "rgba(18, 42, 34, 0.9)";
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 28, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(240, 215, 154, 0.75)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = "#f0d79a";
    ctx.font = "11px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(hint, W / 2, by + 14.5);
    ctx.restore();
  }

  function drawLevel1Hud() {
    ctx.save();
    const x = 336;
    const y = 22;
    const w = 310;
    const h = 84;

    ctx.fillStyle = "rgba(10, 28, 23, 0.86)";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = level1.cadencesMatched ? "#7ee8c7" : "rgba(217, 180, 104, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#f0d79a";
    ctx.font = "bold 11px Georgia, serif";
    const bpmA = metronome.nodes[0].bpm;
    const bpmB = metronome.nodes[1].bpm;
    const gotItems = collectibles.filter((c) => c.collected).length;
    ctx.fillStyle = "#7ee8c7";
    ctx.font = "bold 10px ui-monospace, monospace";
    ctx.textAlign = "right";
    ctx.fillText(`◆ ${gotItems}/${collectibles.length} · ★ ${totalScore}`, x + w - 10, y + 10);
    ctx.textAlign = "left";
    ctx.fillStyle = "#f0d79a";
    ctx.font = "bold 11px Georgia, serif";
    if (currentLevel === 2) {
      const remaining = crackingBlocks.filter((b) => !b.collapsed).length;
      const nextShift = Math.max(0, Math.ceil(level2.shiftInterval - level2.shiftTimer));
      ctx.fillText(`♫ L2 · A:${bpmA} B:${bpmB}`, x + 12, y + 10);
      ctx.font = "11px ui-monospace, monospace";
      ctx.fillStyle = remaining > 1 ? "#f0d79a" : "#ff8a7a";
      ctx.fillText(`Stones: ${remaining}/${crackingBlocks.length} intact · Shift: ${nextShift}s`, x + 12, y + 30);
      ctx.fillStyle = spotlight.enabled ? "#f0d79a" : "#7ee8c7";
      ctx.fillText(`Spotlight: ${spotlight.enabled ? "ON (L)" : "OFF (L)"} · Plat: ${getActiveMovingPlatforms().length} moving`, x + 12, y + 46);
      ctx.fillStyle = level1.cadencesMatched ? "#7ee8c7" : "#dbe6df";
      ctx.fillText(level1.cadencesMatched ? "✓ Gate Open — Reach Moon Gate!" : "○ Drag A & B into gold zones", x + 12, y + 62);
    } else {
      ctx.fillText(`♫ L1 · A:${bpmA} B:${bpmB}`, x + 12, y + 10);

      const step1 = level1.draggedWeight ? "✓" : "○";
      const step2 = level1.cadencesMatched ? "✓" : "○";
      const step3 = level1.completed ? "✓" : "○";

      ctx.font = "11px ui-monospace, monospace";
      ctx.fillStyle = level1.draggedWeight ? "#7ee8c7" : "#dbe6df";
      ctx.fillText(`${step1} 1. Drag pendulum weights (A & B)`, x + 12, y + 30);

      ctx.fillStyle = level1.cadencesMatched ? "#7ee8c7" : "#dbe6df";
      ctx.fillText(`${step2} 2. Match gold target zones`, x + 12, y + 46);

      ctx.fillStyle = level1.completed ? "#7ee8c7" : level1.cadencesMatched ? "#f0d79a" : "#9db3aa";
      ctx.fillText(`${step3} 3. Gate ${level1.cadencesMatched ? "OPEN" : "LOCKED"} · 0 Cracking`, x + 12, y + 62);
    }

    // Clear Win / Lose banner with instant restart option
    if (level1.completed || level2.completed || level2.failed) {
      ctx.fillStyle = "rgba(8, 22, 18, 0.76)";
      ctx.fillRect(0, 0, W, H);

      const bx = W / 2 - 220;
      const by = H / 2 - 82;
      ctx.fillStyle = level2.failed ? "rgba(48, 18, 16, 0.96)" : "rgba(16, 46, 38, 0.96)";
      ctx.beginPath();
      ctx.roundRect(bx, by, 440, 164, 12);
      ctx.fill();
      ctx.strokeStyle = level2.failed ? "#e07a5f" : "#d9b468";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = level2.failed ? "#ffb4a2" : "#f0d79a";
      ctx.font = "bold 24px Georgia, serif";
      ctx.fillText(
        level2.failed ? "Counterweights Collapsed!" : level2.completed ? "Temple Mastered!" : "Level 1 Complete",
        W / 2,
        by + 32
      );

      ctx.fillStyle = level2.failed ? "#f2c6bc" : "#7ee8c7";
      ctx.font = "13px ui-monospace, monospace";
      ctx.fillText(
        level2.failed
          ? `★ ${totalScore} PTS · All counterweights gave way`
          : `Puzzle +${lastPuzzleBonus} · Speed +${lastSpeedBonus} · ★ ${totalScore}`,
        W / 2,
        by + 70
      );

      ctx.fillStyle = "#f0e6d2";
      ctx.font = "italic 12px Georgia, serif";
      ctx.fillText(
        level2.failed
          ? "The sanctum trembles. Tune swiftly and try again."
          : level2.completed
          ? "Harmony is restored! The Moonlit Shrine shines eternally."
          : "The outer terrace awakens. Storm clouds gather ahead in the Sanctum...",
        W / 2,
        by + 96
      );

      ctx.fillStyle = "#dbe6df";
      ctx.font = "13px system-ui, sans-serif";
      ctx.fillText(
        level2.failed
          ? "Press R for instant restart · Press 1 for Level 1"
          : level2.completed
          ? "Press R to replay · Press 1 for Level 1"
          : "Press Enter or 2 for Level 2 · R to replay",
        W / 2,
        by + 126
      );
    }

    ctx.restore();
  }

  function drawCrackingCounterweights() {
    if (currentLevel !== 2) return;
    for (const b of crackingBlocks) {
      if (b.collapsed) continue;
      const jx = (Math.random() - 0.5) * b.shake * 3.5;
      const jy = (Math.random() - 0.5) * b.shake * 2;
      ctx.save();
      ctx.translate(jx, jy);

      // Stone slab body (darkens as it cracks)
      const shade = b.cracks === 0 ? "#858f88" : b.cracks === 1 ? "#6f756e" : "#5a514c";
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 5);
      ctx.fill();

      ctx.strokeStyle = b.cracks >= 2 ? "#e07a5f" : "#b8c0b9";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Progressive crack lines
      if (b.cracks >= 1) {
        ctx.strokeStyle = "#261f1d";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(b.x + b.w * 0.28, b.y);
        ctx.lineTo(b.x + b.w * 0.42, b.y + b.h * 0.55);
        ctx.lineTo(b.x + b.w * 0.35, b.y + b.h);
        ctx.stroke();
      }
      if (b.cracks >= 2) {
        ctx.strokeStyle = "#1b1412";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(b.x + b.w * 0.72, b.y);
        ctx.lineTo(b.x + b.w * 0.58, b.y + b.h * 0.48);
        ctx.lineTo(b.x + b.w * 0.76, b.y + b.h);
        ctx.moveTo(b.x + b.w * 0.42, b.y + b.h * 0.55);
        ctx.lineTo(b.x + b.w * 0.58, b.y + b.h * 0.48);
        ctx.stroke();
      }

      ctx.fillStyle = b.cracks === 0 ? "#d9e2dc" : b.cracks === 1 ? "#f0d79a" : "#ff9b7a";
      ctx.font = "bold 8px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const stageLabel = b.cracks === 0 ? "INTACT" : b.cracks === 1 ? "CRACK 1" : "CRIT!";
      ctx.fillText(stageLabel, b.x + b.w / 2, b.y + b.h / 2);

      // Tiny crack progress bar along bottom edge
      const pct = Math.min(1, b.progress / b.maxCracks);
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(b.x + 6, b.y + b.h - 4, b.w - 12, 2.5);
      ctx.fillStyle = b.cracks >= 2 ? "#ff6b57" : "#f0d79a";
      ctx.fillRect(b.x + 6, b.y + b.h - 4, (b.w - 12) * pct, 2.5);

      ctx.restore();
    }

    // Expanding shockwaves from collapsed counterweights
    for (const sw of shockwaves) {
      ctx.save();
      ctx.globalAlpha = sw.alpha * 0.7;
      ctx.strokeStyle = "#f0b47a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Falling rubble chunks
    for (const r of level2.rubble) {
      ctx.fillStyle = "#6e6862";
      ctx.fillRect(r.x, r.y, r.size, r.size);
    }
  }

  function drawDarknessAndSpotlight() {
    if (!spotlight.enabled) return;

    // 1. Fill offscreen layer with deep night jade darkness
    lightCtx.globalCompositeOperation = "source-over";
    lightCtx.clearRect(0, 0, W, H);
    lightCtx.fillStyle = "rgba(6, 15, 13, 0.78)";
    lightCtx.fillRect(0, 0, W, H);

    // 2. Cut out visible areas
    lightCtx.globalCompositeOperation = "destination-out";

    // Rotating spotlight cone with smooth feathered multi-stop falloff (Phase 18)
    const ox = spotlight.originX;
    const oy = spotlight.originY;
    const a1 = spotlight.angle - spotlight.spread;
    const a2 = spotlight.angle + spotlight.spread;
    const coneGrad = lightCtx.createRadialGradient(ox, oy, 16, ox, oy, spotlight.length);
    coneGrad.addColorStop(0, "rgba(0,0,0,0.98)");
    coneGrad.addColorStop(0.45, "rgba(0,0,0,0.92)");
    coneGrad.addColorStop(0.78, "rgba(0,0,0,0.68)");
    coneGrad.addColorStop(1, "rgba(0,0,0,0)");
    lightCtx.fillStyle = coneGrad;
    lightCtx.beginPath();
    lightCtx.moveTo(ox, oy);
    lightCtx.arc(ox, oy, spotlight.length, a1, a2);
    lightCtx.closePath();
    lightCtx.fill();

    // Soft personal aura around player for fair visibility
    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;
    const pGrad = lightCtx.createRadialGradient(px, py, 10, px, py, 95);
    pGrad.addColorStop(0, "rgba(0,0,0,0.82)");
    pGrad.addColorStop(1, "rgba(0,0,0,0)");
    lightCtx.fillStyle = pGrad;
    lightCtx.beginPath();
    lightCtx.arc(px, py, 95, 0, Math.PI * 2);
    lightCtx.fill();

    // Warm halos around stone lanterns & Moon Gate landmark
    for (const h of [
      { x: 330, y: 565, r: 85, a: 0.65 },
      { x: 890, y: 565, r: 85, a: 0.65 },
      { x: level1.gateX, y: level1.gateY - 56, r: 105, a: 0.45 + level1.gateGlow * 0.4 },
    ]) {
      const hg = lightCtx.createRadialGradient(h.x, h.y, 8, h.x, h.y, h.r);
      hg.addColorStop(0, `rgba(0,0,0,${h.a})`);
      hg.addColorStop(1, "rgba(0,0,0,0)");
      lightCtx.fillStyle = hg;
      lightCtx.beginPath();
      lightCtx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      lightCtx.fill();
    }

    // 3. Composite darkness overlay onto main canvas
    ctx.drawImage(lightCanvas, 0, 0);

    // Subtle golden spotlight beam tint for atmosphere
    ctx.save();
    const beamGrad = ctx.createRadialGradient(ox, oy, 10, ox, oy, spotlight.length);
    beamGrad.addColorStop(0, "rgba(255, 232, 168, 0.22)");
    beamGrad.addColorStop(0.65, "rgba(255, 224, 150, 0.06)");
    beamGrad.addColorStop(1, "rgba(255, 224, 150, 0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.arc(ox, oy, spotlight.length, a1, a2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawAdvancedPlatforms() {
    for (const ap of advancedPlatforms) {
      ctx.save();
      const cx = ap.x + ap.w / 2;
      const cy = ap.y + ap.h / 2;
      ctx.translate(cx, cy);
      if (ap.kind === "rotating") ctx.rotate(ap.angle);
      if (ap.kind === "disappearing") ctx.globalAlpha = ap.alpha;

      // Color tint per platform type
      let cTop = "#7ce6c4";
      let cBot = "#1f6e59";
      let border = "#d9b468";
      if (ap.kind === "disappearing") {
        cTop = "#a5f3e8";
        cBot = "#2c7a7b";
        border = "#e6fffa";
      } else if (ap.kind === "rotating") {
        cTop = "#f5d78e";
        cBot = "#9e7025";
        border = "#fff0c4";
      } else if (ap.kind === "orbit") {
        cTop = "#8ee3a1";
        cBot = "#246e48";
        border = "#f0d79a";
      }

      const grad = ctx.createLinearGradient(0, -ap.h / 2, 0, ap.h / 2);
      grad.addColorStop(0, cTop);
      grad.addColorStop(1, cBot);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-ap.w / 2, -ap.h / 2, ap.w, ap.h, 6);
      ctx.fill();

      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Tiny glyph label so each platform type is recognizable at a glance
      ctx.fillStyle = "rgba(10, 28, 22, 0.72)";
      ctx.font = "bold 9px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const tag =
        ap.kind === "disappearing"
          ? "PHASE"
          : ap.kind === "floating"
          ? "FLOAT"
          : ap.kind === "rotating"
          ? "TILT"
          : "∞ ORBIT";
      ctx.fillText(tag, 0, 0.5);

      ctx.restore();
    }
  }

  function drawCollectibles(time) {
    for (const c of collectibles) {
      if (c.collected) continue;
      const bob = Math.sin(time * 3.4 + c.x * 0.05) * 4;
      const cy = c.y + bob;
      ctx.save();
      ctx.translate(c.x, cy);

      if (c.kind === "crystal") {
        // Glowing jade crystal diamond
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 20);
        glow.addColorStop(0, "rgba(126, 232, 199, 0.7)");
        glow.addColorStop(1, "rgba(126, 232, 199, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#5ae0b5";
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(8, 0);
        ctx.lineTo(0, 11);
        ctx.lineTo(-8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#d9fff2";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        // Golden resonance chime orb
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
        glow.addColorStop(0, "rgba(240, 215, 154, 0.78)");
        glow.addColorStop(1, "rgba(240, 215, 154, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#f0d79a";
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff8df";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Floating score reward popups
    for (const ft of floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.fillStyle = ft.color;
      ctx.font = "bold 12px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function drawHazards(time) {
    if (currentLevel !== 2) return;

    // Dangerous floor sections with warning pulse
    for (const hf of hazardFloors) {
      if (hf.state === "safe") continue;
      ctx.save();
      if (hf.state === "warn") {
        ctx.fillStyle = `rgba(240, 180, 70, ${0.35 + Math.sin(time * 22) * 0.25})`;
        ctx.fillRect(hf.x, hf.y, hf.w, hf.h);
      } else {
        ctx.fillStyle = "#e0533c";
        ctx.fillRect(hf.x, hf.y, hf.w, hf.h);
        // Little ember spikes
        ctx.fillStyle = "#ffd199";
        for (let sx = hf.x + 6; sx < hf.x + hf.w - 6; sx += 14) {
          ctx.beginPath();
          ctx.moveTo(sx, hf.y);
          ctx.lineTo(sx + 5, hf.y - 10);
          ctx.lineTo(sx + 10, hf.y);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Falling stone hazards & warning indicators
    for (const fs of fallingStones) {
      if (fs.state === "warn") {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 130, 100, ${0.45 + Math.sin(time * 24) * 0.35})`;
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(fs.x + fs.w / 2, 0);
        ctx.lineTo(fs.x + fs.w / 2, 616);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#ff8a70";
        ctx.font = "bold 14px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText("!", fs.x + fs.w / 2, 24);
        ctx.restore();
      } else if (fs.state === "fall") {
        ctx.fillStyle = "#5c534c";
        ctx.fillRect(fs.x, fs.y, fs.w, fs.h);
        ctx.strokeStyle = "#e07a5f";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(fs.x, fs.y, fs.w, fs.h);
      }
    }

    // Ancient temple guardian sentinel
    const g = templeGuardian;
    ctx.save();
    ctx.translate(g.x + g.w / 2, g.y + g.h);
    ctx.scale(g.dir, 1);
    ctx.fillStyle = "#48544e";
    ctx.beginPath();
    ctx.roundRect(-14, -34, 28, 34, 6);
    ctx.fill();
    ctx.strokeStyle = "#d9b468";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Glowing amber eye
    ctx.fillStyle = "#ff7a59";
    ctx.beginPath();
    ctx.arc(6, -24, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLevelProgressIndicator() {
    ctx.save();
    const x = W - 156;
    const y = 22;
    ctx.fillStyle = "rgba(10, 28, 23, 0.84)";
    ctx.beginPath();
    ctx.roundRect(x, y, 128, 28, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(217, 180, 104, 0.55)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const l1Icon = level1.completed || level2Unlocked ? "✓" : "●";
    const l2Icon = level2.completed ? "✓" : level2Unlocked ? "●" : "🔒";
    ctx.fillStyle = "#f0d79a";
    ctx.font = "bold 11px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`L1 ${l1Icon}  —  L2 ${l2Icon}`, x + 64, y + 14.5);
    ctx.restore();
  }

  function drawAchievementToast() {
    if (!achievementToast) return;
    ctx.save();
    const tw = 300;
    const th = 52;
    const tx = W / 2 - tw / 2;
    const ty = H - 72;
    const alpha = Math.min(1, achievementToast.timer * 2);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(16, 46, 38, 0.95)";
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, th, 10);
    ctx.fill();
    ctx.strokeStyle = "#f0d79a";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#f0d79a";
    ctx.font = "bold 12px Georgia, serif";
    ctx.fillText(`★ ACHIEVEMENT: ${achievementToast.title}`, W / 2, ty + 20);
    ctx.fillStyle = "#7ee8c7";
    ctx.font = "11px ui-monospace, monospace";
    ctx.fillText(achievementToast.desc, W / 2, ty + 38);
    ctx.restore();
  }

  function render(time) {
    ctx.save();
    if (screenShake > 0.1) {
      ctx.translate((Math.random() - 0.5) * screenShake * 1.5, (Math.random() - 0.5) * screenShake * 1.5);
    }
    drawSkyAndMountains(time);
    drawBackgroundArchitecture(time);

    // Decorative garden elements (behind jade platforms)
    drawBamboo(48, 616, 210, 0.2, time);
    drawBamboo(72, 616, 175, 1.5, time);
    drawBamboo(1210, 616, 230, 0.9, time);
    drawBamboo(1238, 616, 185, 2.1, time);
    drawBlossomTree(165, 616);
    drawBlossomTree(1070, 616);

    // Ground, ancient guardian statues & stone lanterns
    drawStoneTerraceGround(time);
    drawAncientStatue(395, 616);
    drawAncientStatue(845, 616);
    drawStoneLantern(330, 616, time);
    drawStoneLantern(890, 616, time);

    // Floating red paper lanterns
    drawFloatingPaperLantern(470, 128, 0.3, time);
    drawFloatingPaperLantern(785, 152, 1.8, time);
    drawFloatingPaperLantern(1060, 108, 2.9, time);

    // Jade platforms, advanced platforms, collectibles & Level 2 cracking stone counterweights
    drawJadePlatforms(time);
    drawAdvancedPlatforms();
    drawCrackingCounterweights();
    drawHazards(time);
    drawCollectibles(time);

    // Player, weather, fog & ambient effects
    drawPlayer(time);
    drawPetalsAndDust();
    drawWeatherAndFog(time);

    // Darkness overlay & rotating spotlight cone
    drawDarknessAndSpotlight();

    // Jade Tablet Metronome & Level objective HUD (always readable above darkness)
    drawJadeTabletMetronome();
    drawLevel1Hud();
    drawChallengeHintBanner();
    drawLevelProgressIndicator();
    drawAchievementToast();
    ctx.restore();
  }

  // Phase 8: Main Menu & Ambient Pentatonic Temple Music (Web Audio API)
  const mainMenuEl = document.getElementById("mainMenu");
  const levelPanelEl = document.getElementById("levelPanel");
  const instructionsPanelEl = document.getElementById("instructionsPanel");
  const exitPanelEl = document.getElementById("exitPanel");
  const btnMusicEl = document.getElementById("btnMusic");

  let inMenu = true;

  function showSubpanel(target) {
    levelPanelEl.classList.toggle("hidden", target !== levelPanelEl);
    instructionsPanelEl.classList.toggle("hidden", target !== instructionsPanelEl);
    exitPanelEl.classList.toggle("hidden", target !== exitPanelEl);
  }

  function startGame(lvl = 1) {
    inMenu = false;
    paused = false;
    mainMenuEl.classList.add("hidden");
    const pm = document.getElementById("pauseMenu");
    if (pm) pm.classList.add("hidden");
    const bp = document.getElementById("btnPause");
    if (bp) bp.style.display = "inline-block";
    showSubpanel(null);
    switchLevel(lvl);
  }

  function showMainMenu() {
    inMenu = true;
    paused = false;
    mainMenuEl.classList.remove("hidden");
    const pm = document.getElementById("pauseMenu");
    if (pm) pm.classList.add("hidden");
    const bp = document.getElementById("btnPause");
    if (bp) bp.style.display = "none";
    showSubpanel(null);
  }

  function togglePause() {
    if (inMenu) return;
    paused = !paused;
    const pm = document.getElementById("pauseMenu");
    if (pm) pm.classList.toggle("hidden", !paused);
    const sp = document.getElementById("pauseSettingsPanel");
    if (sp) sp.classList.add("hidden");
  }

  // Soft procedural Chinese pentatonic melody
  let audioCtx = null;
  let musicTimer = null;
  let musicPlaying = false;
  let noteStep = 0;
  const pentatonicFreqs = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 440.0, 392.0];

  function playPluck(freq) {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.15);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 1.2);
  }

  function playMetronomeTick(freq = 620) {
    if (!audioCtx || !musicPlaying) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.04);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  function playStoneCrack(isCollapse = false) {
    if (!audioCtx || !musicPlaying) return;
    const now = audioCtx.currentTime;
    const dur = isCollapse ? 0.36 : 0.12;
    const sampleCount = Math.floor(audioCtx.sampleRate * dur);
    const buffer = audioCtx.createBuffer(1, sampleCount, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.35));
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(isCollapse ? 420 : 1200, now);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(isCollapse ? 0.18 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    noise.start(now);
  }

  function toggleMusic() {
    if (musicPlaying) {
      musicPlaying = false;
      clearInterval(musicTimer);
      musicTimer = null;
      btnMusicEl.textContent = "♫ Music: OFF (Click to Play)";
      return;
    }
    if (!audioCtx) {
      const AudioContextCls = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCls) return;
      audioCtx = new AudioContextCls();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    musicPlaying = true;
    btnMusicEl.textContent = "♫ Music: ON (Click to Mute)";
    playPluck(pentatonicFreqs[noteStep % pentatonicFreqs.length]);
    noteStep += 1;
    musicTimer = setInterval(() => {
      playPluck(pentatonicFreqs[noteStep % pentatonicFreqs.length]);
      noteStep += 1;
    }, 900);
  }

  loadProgress();
  document.getElementById("btnStart").addEventListener("click", () => startGame(1));
  document.getElementById("btnContinue").addEventListener("click", () => startGame(level2Unlocked ? 2 : 1));
  document.getElementById("btnResetProgress").addEventListener("click", () => {
    level2Unlocked = false;
    totalScore = 0;
    try { localStorage.removeItem(SAVE_KEY); } catch (_) {}
    updateLevelSelectButtons();
  });
  document.getElementById("btnPause").addEventListener("click", togglePause);
  document.getElementById("btnResume").addEventListener("click", togglePause);
  document.getElementById("btnPauseRestart").addEventListener("click", () => {
    togglePause();
    if (currentLevel === 2) resetLevel2();
    else resetLevel();
  });
  document.getElementById("btnPauseSettings").addEventListener("click", () => {
    document.getElementById("pauseSettingsPanel").classList.toggle("hidden");
  });
  document.getElementById("btnPauseMainMenu").addEventListener("click", showMainMenu);
  document.getElementById("btnPauseMusic").addEventListener("click", toggleMusic);
  document.getElementById("btnPauseSpotlight").addEventListener("click", () => {
    spotlight.enabled = !spotlight.enabled;
  });
  document.getElementById("btnLevels").addEventListener("click", () => showSubpanel(levelPanelEl));
  document.getElementById("btnInstructions").addEventListener("click", () => showSubpanel(instructionsPanelEl));
  document.getElementById("btnExit").addEventListener("click", () => showSubpanel(exitPanelEl));
  document.getElementById("btnPlayL1").addEventListener("click", () => startGame(1));
  document.getElementById("btnPlayL2").addEventListener("click", () => {
    if (level2Unlocked) startGame(2);
  });
  updateLevelSelectButtons();
  btnMusicEl.addEventListener("click", toggleMusic);

  // Main fixed-canvas game loop
  let lastTime = 0;
  function gameLoop(timestamp) {
    const time = timestamp / 1000;
    const dt = Math.min(0.05, lastTime ? time - lastTime : 1 / 60);
    lastTime = time;

    if (!paused) {
      update(dt, time);
    }
    render(time);
    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
})();
