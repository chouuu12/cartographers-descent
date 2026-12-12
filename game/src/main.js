// main.js — game state and the loop that ties it together: six
// descents, keyboard and click-to-walk movement, pickups, the locked
// gate, sentry catches, tools, particles, title and finish screens.
// A ?scene=cover|gate|sentry|finish|title parameter stages a named
// moment of the real game (used for the entry screenshots); without
// it, the game simply starts at the title.

import { LEVELS, levelConfig, starRating } from './levels.js';
import { DIRS, bfsPath, blowCrackedWall, cellIndex, generateMaze } from './maze-generator.js';
import { chartedPercent, createFog, revealAround } from './fog-map.js';
import {
  burnOilForStep, burnOilOverTime, createLantern, lightRadiusCells,
  oilState, refillOil, tryCompassPulse,
} from './lantern.js';
import { spawnSentries, sentryCaughtPlayer, stepSentry, updateSentryMotion } from './sentries.js';
import { createPlayer, tryStep, updatePlayerMotion } from './player-movement.js';
import {
  createAudio, playBump, playCaught, playChalk, playCharge, playFinish,
  playFlask, playGate, playKey, playPulse, playShard, playStep, toggleMute,
} from './audio-synth.js';
import { VIEW, cameraFor, drawMazeScene } from './renderer.js';
import {
  drawFinishScreen, drawHud, drawLevelBanner, drawSidePanel, drawTitleScreen,
} from './hud.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seedOffset = Number(params.get('seed') || 0);
const demoScene = params.get('scene');

const state = {
  screen: 'title',
  levelIndex: 0,
  config: levelConfig(0),
  maze: null, fog: null, player: null, lantern: null,
  start: null, exit: null, gate: null, key: null,
  shards: [], flasks: [], toolCaches: [], cracked: [], truePath: [],
  sentries: [], particles: [],
  hasKey: false, shardsFound: 0, steps: 0,
  elapsedMs: 0, totalElapsedMs: 0, totalSteps: 0,
  totalShards: 0, totalShardsPossible: 0,
  levelStartedAt: 0, penaltyMs: 0, frozenElapsedMs: null,
  checkpoint: null, walkQueue: [], heldDirs: [],
  compassPulseUntil: 0, shakeUntil: 0, caughtFlashUntil: 0,
  toast: '', toastUntil: 0, bannerUntil: 0,
  lightRadius: 5, now: performance.now(),
  audio: createAudio(),
  finalStars: 0, finalScore: 0, finalCharted: 0,
  titleButton: null, finishButton: null,
};

function toast(message, ms = 3200) {
  state.toast = message;
  state.toastUntil = state.now + ms;
}

function burst(x, y, color, count = 16, size = 3) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.4 + Math.random() * 1.6;
    state.particles.push({
      x, y, ox: 0, oy: 0,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.5,
      life: 500 + Math.random() * 500, maxLife: 1000, color,
      size: size * (0.6 + Math.random() * 0.8),
    });
  }
}

function loadLevel(index, seedOverride) {
  state.levelIndex = index;
  state.config = levelConfig(index);
  const built = generateMaze(state.config,
    seedOverride ?? (seedOffset ? state.config.seed + seedOffset : undefined));
  state.maze = built.maze;
  state.start = built.start;
  state.exit = built.exit;
  state.gate = built.gate;
  state.key = built.key;
  state.shards = built.shards;
  state.flasks = built.flasks;
  state.toolCaches = built.toolCaches;
  state.cracked = built.cracked;
  state.truePath = built.truePath;
  state.fog = createFog(state.maze);
  state.player = createPlayer(state.start);
  state.lantern = createLantern(state.config);
  state.sentries = spawnSentries(state.maze, state.config.sentries,
    state.start, state.exit, state.config.seed);
  state.hasKey = false;
  state.shardsFound = 0;
  state.steps = 0;
  state.penaltyMs = 0;
  state.frozenElapsedMs = null;
  state.levelStartedAt = state.now;
  state.checkpoint = { ...state.start };
  state.walkQueue = [];
  state.particles = [];
  state.compassPulseUntil = 0;
  revealAround(state.fog, state.maze, state.player.x, state.player.y,
    state.config.light);
  return built;
}

// Stage a scene on a seed whose geometry frames well (exit and gate
// away from the corners), exactly as a lucky real run would look.
function loadStagedLevel(index, fitsFrame) {
  const config = levelConfig(index);
  for (let offset = 0; offset < 80; offset++) {
    const built = generateMaze(config, config.seed + offset * 37);
    if (fitsFrame(built, config)) {
      loadLevel(index, config.seed + offset * 37);
      return;
    }
  }
  loadLevel(index);
}

function startRun() {
  state.totalElapsedMs = 0;
  state.totalSteps = 0;
  state.totalShards = 0;
  state.totalShardsPossible = LEVELS.reduce((sum, l) => sum + l.shards, 0);
  loadLevel(0);
  state.screen = 'playing';
  state.bannerUntil = state.now + 2600;
}

function finishRun() {
  state.totalElapsedMs += state.elapsedMs;
  state.totalSteps += state.steps;
  state.finalCharted = chartedPercent(state.fog, state.maze);
  state.finalStars = starRating(state.totalElapsedMs / 1000,
    state.totalSteps, state.totalShards, state.totalShardsPossible);
  state.finalScore = Math.max(100,
    6000 - Math.floor(state.totalElapsedMs / 1000) * 4
    - state.totalSteps * 2 + state.totalShards * 180
    + state.finalStars * 500);
  state.screen = 'finish';
  playFinish(state.audio);
  burst(state.exit.x, state.exit.y, '#37e08b', 42, 4);
  burst(state.exit.x, state.exit.y, '#f6c453', 30, 3);
}

function completeLevel() {
  if (state.levelIndex >= LEVELS.length - 1) {
    finishRun();
    return;
  }
  state.totalElapsedMs += state.elapsedMs;
  state.totalSteps += state.steps;
  playFinish(state.audio);
  loadLevel(state.levelIndex + 1);
  state.bannerUntil = state.now + 3000;
  toast(`Descended to ${state.config.name}`, 3000);
}

function onEnterCell() {
  const { player } = state;
  revealAround(state.fog, state.maze, player.x, player.y, state.lightRadius);
  if (!state.key.taken && player.x === state.key.x && player.y === state.key.y) {
    state.key.taken = true;
    state.hasKey = true;
    playKey(state.audio);
    burst(player.x, player.y, '#f6c453', 22, 3.4);
    toast('🗝 Brass key found! The barred gate (red on chart) will open.');
  }
  for (const shard of state.shards) {
    if (!shard.taken && player.x === shard.x && player.y === shard.y) {
      shard.taken = true;
      state.shardsFound++;
      state.totalShards++;
      playShard(state.audio);
      burst(player.x, player.y, '#5eead4', 14, 3);
      toast(`◆ Shard recovered (${state.shardsFound}/${state.shards.length})`);
    }
  }
  for (const flask of state.flasks) {
    if (!flask.taken && player.x === flask.x && player.y === flask.y) {
      flask.taken = true;
      refillOil(state.lantern, 38);
      playFlask(state.audio);
      burst(player.x, player.y, '#fbbf24', 14, 3);
      toast('🏮 Oil flask — lantern refilled +38%.');
    }
  }
  for (const cache of state.toolCaches) {
    if (!cache.taken && player.x === cache.x && player.y === cache.y) {
      cache.taken = true;
      if (cache.kind === 'chalk') state.lantern.chalk += 4;
      else state.lantern.charges += 1;
      playChalk(state.audio);
      toast(cache.kind === 'chalk' ? '✕ Chalk cache: +4 marks (C).'
        : '💥 Powder charge: +1 (F cracks a wall).');
    }
  }
  if (player.x === state.exit.x && player.y === state.exit.y) {
    completeLevel();
  }
}

function attemptStep(dir) {
  const targetX = state.player.x + dir.dx;
  const targetY = state.player.y + dir.dy;
  if (!state.gate.open && state.hasKey
    && targetX === state.gate.x && targetY === state.gate.y) {
    state.gate.open = true;
    state.checkpoint = { x: state.gate.x, y: state.gate.y };
    playGate(state.audio);
    state.shakeUntil = state.now + 260;
    burst(state.gate.x, state.gate.y, '#f6c453', 24, 3.4);
    toast('🗝 The gate grinds open. Checkpoint set — the EXIT beacon awaits!');
  }
  const result = tryStep(state.player, state.maze, state.gate, dir, state.now);
  if (result === 'moved') {
    state.steps++;
    burnOilForStep(state.lantern);
    playStep(state.audio);
    onEnterCell();
  } else if (result === 'bumped') {
    playBump(state.audio);
    const crack = state.cracked.find((c) => !c.blown
      && c.x === state.player.x && c.y === state.player.y && c.dir === dir);
    if (crack) toast('This wall is cracked — press F to blow it open.');
  } else if (result === 'gate-locked') {
    playBump(state.audio);
    toast('🔒 Locked. The brass key is somewhere on this side of the gate.');
  }
  return result;
}

function useChalk() {
  if (state.lantern.chalk <= 0) { toast('No chalk left. Find a chalk cache.'); return; }
  const mark = cellIndex(state.maze, state.player.x, state.player.y);
  if (state.fog.chalkMarks.has(mark)) { toast('Already chalked here.'); return; }
  state.fog.chalkMarks.add(mark);
  state.lantern.chalk--;
  playChalk(state.audio);
  toast(`✕ Chalk mark left (${state.lantern.chalk} left). It shows on your chart.`);
}

function useCompass() {
  if (!tryCompassPulse(state.lantern, state.now)) {
    toast('Compass still recharging…');
    return;
  }
  state.compassPulseUntil = state.now + 2600;
  playPulse(state.audio);
  toast('🧭 The compass needle swings toward the EXIT.');
}

function useCharge() {
  const facing = DIRS.find((d) => d.name === state.player.facing);
  const crack = state.cracked.find((c) => !c.blown
    && ((c.x === state.player.x && c.y === state.player.y && c.dir === facing)
      || (c.x === state.player.x + facing.dx && c.y === state.player.y + facing.dy
        && c.dir.dx === -facing.dx && c.dir.dy === -facing.dy)));
  if (!crack) { toast('No cracked wall that way. Face one and press F.'); return; }
  if (state.lantern.charges <= 0) { toast('No powder charges left.'); return; }
  state.lantern.charges--;
  blowCrackedWall(state.maze, crack);
  playCharge(state.audio);
  state.shakeUntil = state.now + 320;
  burst(crack.x, crack.y, '#fdba74', 34, 4);
  burst(crack.x + crack.dir.dx, crack.y + crack.dir.dy, '#a8a29e', 24, 3.4);
  revealAround(state.fog, state.maze, state.player.x, state.player.y,
    state.lightRadius + 1);
  toast('💥 The cracked wall blows open — a shortcut!');
}

function caughtBySentry() {
  playCaught(state.audio);
  state.penaltyMs += 10000;
  state.caughtFlashUntil = state.now + 450;
  state.shakeUntil = state.now + 320;
  burst(state.player.x, state.player.y, '#f87171', 26, 3.6);
  state.player.x = state.checkpoint.x;
  state.player.y = state.checkpoint.y;
  state.player.px = state.checkpoint.x;
  state.player.py = state.checkpoint.y;
  state.player.fromX = state.checkpoint.x;
  state.player.fromY = state.checkpoint.y;
  state.player.moveT = 1;
  state.walkQueue = [];
  toast('🔴 Caught! You wake at the checkpoint. +10s on the clock.', 3800);
}

const KEY_DIRS = {
  ArrowUp: DIRS[0], KeyW: DIRS[0],
  ArrowRight: DIRS[1], KeyD: DIRS[1],
  ArrowDown: DIRS[2], KeyS: DIRS[2],
  ArrowLeft: DIRS[3], KeyA: DIRS[3],
};

window.addEventListener('keydown', (event) => {
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    if (state.screen === 'title') startRun();
    if (state.screen !== 'playing') return;
    if (!state.heldDirs.includes(KEY_DIRS[event.code])) {
      state.heldDirs.push(KEY_DIRS[event.code]);
    }
    state.walkQueue = [];
    attemptStep(KEY_DIRS[event.code]);
    return;
  }
  if (event.code === 'Enter') {
    if (state.screen === 'title' || state.screen === 'finish') startRun();
  } else if (state.screen === 'playing' && event.code === 'KeyC') useChalk();
  else if (state.screen === 'playing' && event.code === 'Space') {
    event.preventDefault(); useCompass();
  } else if (state.screen === 'playing' && event.code === 'KeyF') useCharge();
  else if (event.code === 'KeyM') {
    toast(toggleMute(state.audio) ? 'Sound muted.' : 'Sound on.');
  } else if (state.screen === 'playing' && event.code === 'KeyR') {
    const keepTotal = state.totalElapsedMs;
    loadLevel(state.levelIndex);
    state.totalElapsedMs = keepTotal;
    toast('Level restarted. The chart is blank again.');
  }
});

window.addEventListener('keyup', (event) => {
  if (KEY_DIRS[event.code]) {
    state.heldDirs = state.heldDirs.filter((d) => d !== KEY_DIRS[event.code]);
  }
});

canvas.addEventListener('click', (event) => {
  const rect = canvas.getBoundingClientRect();
  const mx = (event.clientX - rect.left) * (1280 / rect.width);
  const my = (event.clientY - rect.top) * (720 / rect.height);
  if (state.screen === 'title') {
    const b = state.titleButton;
    if (b && mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) startRun();
    return;
  }
  if (state.screen === 'finish') {
    const b = state.finishButton;
    if (b && mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) startRun();
    return;
  }
  if (state.screen !== 'playing' || mx >= VIEW.w) return;
  const cam = cameraFor(state);
  const cellX = Math.floor((mx + cam.camX) / VIEW.cell);
  const cellY = Math.floor((my + cam.camY) / VIEW.cell);
  if (cellX < 0 || cellY < 0 || cellX >= state.maze.cols || cellY >= state.maze.rows) return;
  const blocked = state.gate.open ? null
    : new Set([cellIndex(state.maze, state.gate.x, state.gate.y)]);
  const path = bfsPath(state.maze, state.player, { x: cellX, y: cellY }, blocked);
  if (!path || path.length < 2) {
    toast(state.gate.open ? 'No corridor leads there.'
      : 'No way there yet — the gate is locked.');
    return;
  }
  state.walkQueue = [];
  for (let i = 1; i < path.length; i++) {
    const dx = path[i].x - path[i - 1].x, dy = path[i].y - path[i - 1].y;
    state.walkQueue.push(DIRS.find((d) => d.dx === dx && d.dy === dy));
  }
  toast(`Walking the charted corridor (${state.walkQueue.length} steps)…`, 1600);
});

function update(dtMs) {
  state.lightRadius = lightRadiusCells(state.config, state.lantern, state.now);
  if (state.screen !== 'playing') return;
  if (state.frozenElapsedMs !== null) {
    state.elapsedMs = state.frozenElapsedMs;
  } else {
    state.elapsedMs = state.now - state.levelStartedAt + state.penaltyMs;
    burnOilOverTime(state.lantern, dtMs);
  }

  const arrived = updatePlayerMotion(state.player, dtMs,
    oilState(state.lantern) === 'empty');
  if (arrived || state.player.moveT >= 1) {
    if (state.player.queuedDir) {
      const dir = state.player.queuedDir;
      state.player.queuedDir = null;
      attemptStep(dir);
    } else if (state.walkQueue.length > 0) {
      attemptStep(state.walkQueue.shift());
    } else if (state.heldDirs.length > 0) {
      attemptStep(state.heldDirs[state.heldDirs.length - 1]);
    }
  }
  revealAround(state.fog, state.maze, state.player.x, state.player.y,
    state.lightRadius);

  if (!demoScene) {
    for (const sentry of state.sentries) {
      stepSentry(sentry, state.maze, state.gate, state.player, state.now);
      updateSentryMotion(sentry, dtMs);
      if (sentryCaughtPlayer(sentry, state.player)) caughtBySentry();
    }
  }
  for (const p of state.particles) {
    p.life -= dtMs;
    p.ox += p.vx * dtMs * 0.06;
    p.oy += p.vy * dtMs * 0.06;
    p.vy += dtMs * 0.0012;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function draw() {
  drawMazeScene(ctx, state);
  drawSidePanel(ctx, state);
  drawHud(ctx, state);
  if (state.screen === 'title') drawTitleScreen(ctx, state);
  if (state.screen === 'playing') drawLevelBanner(ctx, state);
  if (state.screen === 'finish') drawFinishScreen(ctx, state);
}

let lastFrame = performance.now();
function frame(nowMs) {
  const dt = Math.min(50, nowMs - lastFrame);
  lastFrame = nowMs;
  state.now = nowMs;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

// --- Staged scenes for the entry screenshots: real game state, set
// up mid-run exactly as a player could reach it. ---
function revealPath(fraction) {
  const upto = Math.floor(state.truePath.length * fraction);
  for (let i = 0; i <= upto && i < state.truePath.length; i++) {
    const cell = state.truePath[i];
    revealAround(state.fog, state.maze, cell.x, cell.y, 3.3);
  }
  return state.truePath[Math.min(upto, state.truePath.length - 1)];
}

function placePlayerAt(cell) {
  state.player.x = cell.x; state.player.y = cell.y;
  state.player.px = cell.x; state.player.py = cell.y;
  state.player.fromX = cell.x; state.player.fromY = cell.y;
  state.player.moveT = 1;
  revealAround(state.fog, state.maze, cell.x, cell.y, state.config.light);
}

function stageScene(name) {
  state.totalShardsPossible = LEVELS.reduce((sum, l) => sum + l.shards, 0);
  if (name === 'title') {
    loadLevel(0);
    revealPath(0.35);
    placePlayerAt(state.truePath[8]);
    state.screen = 'title';
    return;
  }
  if (name === 'cover') {
    loadStagedLevel(3, (built, cfg) =>
      built.exit.x > cfg.cols * 0.35 && built.exit.x < cfg.cols * 0.8
      && built.exit.y > cfg.rows * 0.25 && built.exit.y < cfg.rows * 0.78);
    state.screen = 'playing';
    revealPath(0.94);
    state.gate.open = true;
    state.hasKey = true;
    state.key.taken = true;
    const nearExit = state.truePath[state.truePath.length - 7];
    placePlayerAt(nearExit);
    state.player.facing = 'east';
    state.shardsFound = 4;
    state.shards.slice(0, 4).forEach((s) => { s.taken = true; });
    state.lantern.oil = 63;
    state.lantern.chalk = 4;
    state.lantern.charges = 2;
    state.steps = 412;
    state.frozenElapsedMs = 277000;
    state.elapsedMs = 277000;
    const markAt = state.truePath[state.truePath.length - 12];
    state.fog.chalkMarks.add(cellIndex(state.maze, markAt.x, markAt.y));
    toast('◆ Shard recovered (4/6) — the EXIT beacon is close now!', 60000);
    return;
  }
  if (name === 'gate') {
    loadStagedLevel(1, (built, cfg) => {
      const gi = built.truePath.findIndex(
        (c) => c.x === built.gate.x && c.y === built.gate.y);
      const before = built.truePath[Math.max(0, gi - 1)];
      return built.gate.y > cfg.rows * 0.3 && built.gate.y < cfg.rows * 0.72
        && built.gate.x > cfg.cols * 0.3 && built.gate.x < cfg.cols * 0.75
        && before.y === built.gate.y;
    });
    state.screen = 'playing';
    revealPath(0.66);
    state.hasKey = true;
    state.key.taken = true;
    const gateIndex = state.truePath.findIndex(
      (c) => c.x === state.gate.x && c.y === state.gate.y);
    placePlayerAt(state.truePath[Math.max(0, gateIndex - 2)]);
    revealAround(state.fog, state.maze, state.gate.x, state.gate.y, 2.4);
    state.player.facing = 'east';
    state.shardsFound = 2;
    state.shards.slice(0, 2).forEach((s) => { s.taken = true; });
    state.lantern.oil = 78;
    state.steps = 186;
    state.frozenElapsedMs = 142000;
    state.elapsedMs = 142000;
    toast('🗝 Brass key in hand — walk into the barred gate to open it.', 60000);
    return;
  }
  if (name === 'sentry') {
    loadStagedLevel(4, (built, cfg) => {
      const mid = built.truePath[Math.floor(built.truePath.length * 0.52)];
      return mid.x > cfg.cols * 0.3 && mid.x < cfg.cols * 0.72
        && mid.y > cfg.rows * 0.3 && mid.y < cfg.rows * 0.72;
    });
    state.screen = 'playing';
    revealPath(0.55);
    state.gate.open = true;
    state.hasKey = true;
    state.key.taken = true;
    const at = Math.floor(state.truePath.length * 0.52);
    placePlayerAt(state.truePath[at]);
    state.player.facing = 'east';
    if (state.sentries[0]) {
      const ahead = state.truePath[Math.min(at + 4, state.truePath.length - 1)];
      Object.assign(state.sentries[0], {
        x: ahead.x, y: ahead.y, px: ahead.x, py: ahead.y,
        fromX: ahead.x, fromY: ahead.y, moveT: 1,
      });
      revealAround(state.fog, state.maze, ahead.x, ahead.y, 2);
    }
    for (let i = 6; i < at; i += 7) {
      const cell = state.truePath[i];
      state.fog.chalkMarks.add(cellIndex(state.maze, cell.x, cell.y));
    }
    state.compassPulseUntil = state.now + 60000;
    state.lantern.compassReadyAt = state.now + 60000;
    state.shardsFound = 3;
    state.lantern.oil = 41;
    state.steps = 538;
    state.frozenElapsedMs = 391000;
    state.elapsedMs = 391000;
    toast('🧭 Compass pulse: the needle points to the EXIT. Sentry ahead!', 60000);
    return;
  }
  if (name === 'finish') {
    loadLevel(5);
    state.screen = 'playing';
    revealPath(1);
    // Ink most of the chart, as a thorough run would.
    for (let y = 0; y < state.maze.rows; y += 2) {
      for (let x = 0; x < state.maze.cols; x += 2) {
        revealAround(state.fog, state.maze, x, y, 1.6);
      }
    }
    state.gate.open = true;
    state.hasKey = true;
    state.key.taken = true;
    placePlayerAt(state.truePath[state.truePath.length - 3]);
    state.totalElapsedMs = 0;
    state.elapsedMs = 754000;
    state.frozenElapsedMs = 754000;
    state.steps = 1846;
    state.totalSteps = 0;
    state.totalShards = 27;
    state.shardsFound = 6;
    state.lantern.oil = 34;
    finishRun();
    state.elapsedMs = 754000;
    return;
  }
  loadLevel(0);
  state.screen = 'title';
}

if (demoScene) stageScene(demoScene);
else {
  loadLevel(0);
  revealPath(0.3);
  placePlayerAt(state.truePath[6]);
  state.screen = 'title';
}
requestAnimationFrame(frame);
