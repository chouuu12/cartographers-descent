// renderer.js — draws the labyrinth itself: stone walls with a teal
// bevel that read instantly, parchment floors, the green-gold exit
// portal with its beacon of light, the brass key, the barred gate,
// shards, oil flasks, chalk crosses, cracked walls, sentries in red
// hoods and the cartographer with her lantern. Fog dims what the
// lantern is not touching; charted cells stay faintly visible.

import { DIRS, hasWall } from './maze-generator.js';
import { isSeen } from './fog-map.js';
import { bumpOffset } from './player-movement.js';

export const VIEW = { x: 0, y: 0, w: 872, h: 720, cell: 46 };

export function cameraFor(state) {
  const { maze, player } = state;
  const worldW = maze.cols * VIEW.cell, worldH = maze.rows * VIEW.cell;
  let camX = (player.px + 0.5) * VIEW.cell - VIEW.w / 2;
  let camY = (player.py + 0.5) * VIEW.cell - VIEW.h / 2;
  camX = worldW <= VIEW.w ? (worldW - VIEW.w) / 2
    : Math.max(0, Math.min(worldW - VIEW.w, camX));
  camY = worldH <= VIEW.h ? (worldH - VIEW.h) / 2
    : Math.max(0, Math.min(worldH - VIEW.h, camY));
  if (state.shakeUntil > state.now) {
    const s = (state.shakeUntil - state.now) / 260;
    camX += Math.sin(state.now * 0.09) * 5 * s;
    camY += Math.cos(state.now * 0.11) * 4 * s;
  }
  return { camX, camY };
}

function cellRect(cam, x, y) {
  return {
    x: VIEW.x + x * VIEW.cell - cam.camX,
    y: VIEW.y + y * VIEW.cell - cam.camY,
    s: VIEW.cell,
  };
}

function drawFloorAndWalls(ctx, state, cam) {
  const { maze, fog, player, lightRadius } = state;
  const x0 = Math.max(0, Math.floor(cam.camX / VIEW.cell) - 1);
  const y0 = Math.max(0, Math.floor(cam.camY / VIEW.cell) - 1);
  const x1 = Math.min(maze.cols - 1, x0 + Math.ceil(VIEW.w / VIEW.cell) + 2);
  const y1 = Math.min(maze.rows - 1, y0 + Math.ceil(VIEW.h / VIEW.cell) + 2);

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const r = cellRect(cam, x, y);
      const dist = Math.hypot(x - player.px, y - player.py);
      const lit = Math.max(0, 1 - dist / (lightRadius + 0.6));
      const seen = isSeen(fog, maze, x, y);
      if (!seen && lit <= 0) {
        ctx.fillStyle = '#04100f';
        ctx.fillRect(r.x, r.y, r.s + 1, r.s + 1);
        continue;
      }
      const checker = (x + y) % 2 === 0;
      const base = checker ? [216, 196, 150] : [198, 176, 128];
      const dim = 0.36 + 0.64 * Math.pow(lit, 0.8);
      ctx.fillStyle = `rgb(${base.map((v) => Math.round(v * dim)).join(',')})`;
      ctx.fillRect(r.x, r.y, r.s + 1, r.s + 1);
      // worn stone flecks, deterministic per cell
      ctx.fillStyle = `rgba(90,67,34,${0.16 * dim})`;
      const fleck = ((x * 73856093) ^ (y * 19349663)) >>> 0;
      ctx.fillRect(r.x + (fleck % 30) + 6, r.y + ((fleck >> 5) % 30) + 6, 4, 3);
      ctx.fillRect(r.x + ((fleck >> 9) % 30) + 6, r.y + ((fleck >> 13) % 30) + 6, 3, 3);
    }
  }

  // Walls as thick beveled strokes on cell edges.
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dist = Math.hypot(x - player.px, y - player.py);
      const lit = Math.max(0, 1 - dist / (lightRadius + 0.9));
      const seen = isSeen(fog, maze, x, y);
      if (!seen && lit <= 0) continue;
      const r = cellRect(cam, x, y);
      const dim = 0.42 + 0.58 * Math.pow(lit, 0.7);
      for (const dir of DIRS) {
        if (!hasWall(maze, x, y, dir)) continue;
        if ((dir.name === 'south' || dir.name === 'east')
          && isSeen(fog, maze, x + dir.dx, y + dir.dy) && lit <= 0) continue;
        drawWallSegment(ctx, r, dir.name, dim);
      }
    }
  }
}

function drawWallSegment(ctx, r, side, dim) {
  const t = 11;
  let x = r.x, y = r.y, w = r.s, h = t;
  if (side === 'south') y = r.y + r.s - t;
  if (side === 'west') { w = t; h = r.s; }
  if (side === 'east') { x = r.x + r.s - t; w = t; h = r.s; }
  const stone = [23, 74, 72].map((v) => Math.round(v * dim + 8));
  const crest = [64, 160, 148].map((v) => Math.round(v * dim + 10));
  ctx.fillStyle = `rgb(${stone.join(',')})`;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = `rgb(${crest.join(',')})`;
  if (side === 'north' || side === 'south') ctx.fillRect(x, y + t - 3, w, 3);
  else ctx.fillRect(x + t - 3, y, 3, h);
}

function glowDot(ctx, cx, cy, radius, color) {
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill();
}

function drawExitPortal(ctx, state, cam) {
  const { exit, now } = state;
  const r = cellRect(cam, exit.x, exit.y);
  const cx = r.x + r.s / 2, cy = r.y + r.s / 2;
  // Beacon: a column of green-gold light, visible through fog so the
  // way out is always worth hunting toward.
  const beam = ctx.createLinearGradient(0, cy - 190, 0, cy);
  beam.addColorStop(0, 'rgba(55,224,139,0)');
  beam.addColorStop(1, 'rgba(55,224,139,0.34)');
  ctx.fillStyle = beam;
  const sway = Math.sin(now * 0.0016) * 4;
  ctx.beginPath();
  ctx.moveTo(cx - 7 + sway, cy - 190);
  ctx.lineTo(cx + 7 + sway, cy - 190);
  ctx.lineTo(cx + 20, cy);
  ctx.lineTo(cx - 20, cy);
  ctx.closePath(); ctx.fill();
  glowDot(ctx, cx, cy, 74 + Math.sin(now * 0.004) * 8, 'rgba(55,224,139,0.4)');
  // Portal ring with a swirling core.
  ctx.strokeStyle = '#37e08b';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#f6c453';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 12, now * 0.002, now * 0.002 + Math.PI * 1.45);
  ctx.stroke();
  ctx.fillStyle = '#d8ffe9';
  ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b8ffd9';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', cx, cy - 27);
}

function drawGate(ctx, state, cam) {
  const { gate } = state;
  if (gate.open) return;
  const r = cellRect(cam, gate.x, gate.y);
  ctx.fillStyle = 'rgba(90,40,38,0.85)';
  ctx.fillRect(r.x + 3, r.y + 3, r.s - 6, r.s - 6);
  ctx.strokeStyle = '#2b2b30';
  ctx.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    const bx = r.x + 8 + i * ((r.s - 16) / 3);
    ctx.beginPath(); ctx.moveTo(bx, r.y + 4); ctx.lineTo(bx, r.y + r.s - 4); ctx.stroke();
  }
  ctx.strokeStyle = '#45454e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(r.x + 4, r.y + r.s / 2); ctx.lineTo(r.x + r.s - 4, r.y + r.s / 2);
  ctx.stroke();
  // Padlock
  ctx.fillStyle = '#e9b949';
  ctx.fillRect(r.x + r.s / 2 - 7, r.y + r.s / 2 - 2, 14, 12);
  ctx.strokeStyle = '#e9b949';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(r.x + r.s / 2, r.y + r.s / 2 - 2, 6, Math.PI, 0);
  ctx.stroke();
}

function drawKeyAndPickups(ctx, state, cam) {
  const { key, shards, flasks, toolCaches, fog, maze, now } = state;
  const bob = Math.sin(now * 0.005) * 2.5;
  if (!key.taken && isSeen(fog, maze, key.x, key.y)) {
    const r = cellRect(cam, key.x, key.y);
    const cx = r.x + r.s / 2, cy = r.y + r.s / 2 + bob;
    glowDot(ctx, cx, cy, 34, 'rgba(246,196,83,0.45)');
    ctx.strokeStyle = '#e9b949'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx - 7, cy, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 15, cy); ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + 10, cy); ctx.lineTo(cx + 10, cy + 7);
    ctx.moveTo(cx + 15, cy); ctx.lineTo(cx + 15, cy + 9);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('KEY', cx, cy - 15);
  }
  for (const shard of shards) {
    if (shard.taken || !isSeen(fog, maze, shard.x, shard.y)) continue;
    const r = cellRect(cam, shard.x, shard.y);
    const cx = r.x + r.s / 2, cy = r.y + r.s / 2 + bob;
    glowDot(ctx, cx, cy, 24, 'rgba(94,234,212,0.4)');
    ctx.fillStyle = '#5eead4';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11); ctx.lineTo(cx + 7, cy);
    ctx.lineTo(cx, cy + 11); ctx.lineTo(cx - 7, cy);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ccfbf1';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11); ctx.lineTo(cx + 7, cy); ctx.lineTo(cx, cy);
    ctx.closePath(); ctx.fill();
  }
  for (const flask of flasks) {
    if (flask.taken || !isSeen(fog, maze, flask.x, flask.y)) continue;
    const r = cellRect(cam, flask.x, flask.y);
    const cx = r.x + r.s / 2, cy = r.y + r.s / 2;
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 3, cy - 12, 6, 8);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(cx - 3, cy + 1, 3, 0, Math.PI * 2); ctx.fill();
  }
  for (const cache of toolCaches) {
    if (cache.taken || !isSeen(fog, maze, cache.x, cache.y)) continue;
    const r = cellRect(cam, cache.x, cache.y);
    const cx = r.x + r.s / 2, cy = r.y + r.s / 2;
    ctx.fillStyle = cache.kind === 'chalk' ? '#f8fafc' : '#7c2d12';
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(-0.5);
    ctx.fillRect(-11, -3.5, 22, 7);
    ctx.restore();
    ctx.fillStyle = cache.kind === 'chalk' ? '#334155' : '#fdba74';
    ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(cache.kind === 'chalk' ? 'CHALK' : 'CHARGE', cx, cy + 18);
  }
}

function drawCrackedWalls(ctx, state, cam) {
  const { cracked, fog, maze } = state;
  ctx.strokeStyle = 'rgba(253,224,171,0.9)';
  ctx.lineWidth = 2;
  for (const crack of cracked) {
    if (crack.blown || !isSeen(fog, maze, crack.x, crack.y)) continue;
    const r = cellRect(cam, crack.x, crack.y);
    let cx = r.x + r.s / 2, cy = r.y + r.s / 2;
    cx += crack.dir.dx * (r.s / 2 - 6);
    cy += crack.dir.dy * (r.s / 2 - 6);
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 9); ctx.lineTo(cx - 1, cy - 2);
    ctx.lineTo(cx - 6, cy + 3); ctx.lineTo(cx + 2, cy + 10);
    ctx.moveTo(cx - 1, cy - 2); ctx.lineTo(cx + 8, cy - 6);
    ctx.moveTo(cx - 6, cy + 3); ctx.lineTo(cx + 7, cy + 6);
    ctx.stroke();
  }
}

function drawChalkMarks(ctx, state, cam) {
  const { fog, maze } = state;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  for (const mark of fog.chalkMarks) {
    const mx = mark % maze.cols, my = Math.floor(mark / maze.cols);
    const r = cellRect(cam, mx, my);
    const cx = r.x + r.s / 2, cy = r.y + r.s / 2, s = 10;
    ctx.beginPath();
    ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy + s);
    ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function drawSentry(ctx, sentry, cam, now) {
  const r = cellRect(cam, sentry.px, sentry.py);
  const cx = r.x + r.s / 2, cy = r.y + r.s / 2 + Math.sin(now * 0.006 + sentry.x) * 1.5;
  glowDot(ctx, cx, cy, 30, 'rgba(220,38,38,0.28)');
  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy + 15);
  ctx.quadraticCurveTo(cx - 13, cy - 8, cx, cy - 16);
  ctx.quadraticCurveTo(cx + 13, cy - 8, cx + 12, cy + 15);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#450a0a';
  ctx.beginPath(); ctx.arc(cx, cy - 6, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fca5a5';
  ctx.beginPath();
  ctx.arc(cx - 3.2, cy - 6, 1.7, 0, Math.PI * 2);
  ctx.arc(cx + 3.2, cy - 6, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fecaca';
  ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('SENTRY', cx, cy - 21);
}

function drawCartographer(ctx, state, cam) {
  const { player, now } = state;
  const bump = bumpOffset(player, now);
  const r = cellRect(cam, player.px + bump.x, player.py + bump.y);
  const cx = r.x + r.s / 2, cy = r.y + r.s / 2;
  const bob = player.moveT < 1 ? Math.abs(Math.sin(now * 0.02)) * 2 : 0;
  // Lantern halo + a bright ring so the cartographer is never lost
  glowDot(ctx, cx, cy, state.lightRadius * VIEW.cell * 0.92, 'rgba(246,196,83,0.20)');
  glowDot(ctx, cx, cy, 52, 'rgba(246,196,83,0.30)');
  ctx.strokeStyle = 'rgba(253,246,224,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(cx, cy + 15 - bob, 15, 5.5, 0, 0, Math.PI * 2); ctx.stroke();
  // Cloak
  ctx.fillStyle = '#155e63';
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy + 15 - bob);
  ctx.quadraticCurveTo(cx - 12, cy - 6 - bob, cx, cy - 12 - bob);
  ctx.quadraticCurveTo(cx + 12, cy - 6 - bob, cx + 11, cy + 15 - bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy + 15 - bob); ctx.lineTo(cx + 11, cy + 15 - bob);
  ctx.stroke();
  // Head + wide cartographer's hat
  ctx.fillStyle = '#f2c99b';
  ctx.beginPath(); ctx.arc(cx, cy - 10 - bob, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6d3b';
  ctx.beginPath(); ctx.ellipse(cx, cy - 15 - bob, 13, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(cx - 6, cy - 22 - bob, 12, 8);
  // Lantern in hand, swung toward facing
  const swing = { east: [14, 4], west: [-14, 4], north: [10, -8], south: [10, 10] }[player.facing];
  const lx = cx + swing[0], ly = cy + swing[1] - bob;
  glowDot(ctx, lx, ly, 26, 'rgba(251,191,36,0.55)');
  ctx.fillStyle = '#92400e';
  ctx.fillRect(lx - 5, ly - 7, 10, 14);
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(lx - 3, ly - 4, 6, 8);
  ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1.6;
  ctx.strokeRect(lx - 5, ly - 7, 10, 14);
}

function drawCompassPulse(ctx, state, cam) {
  if (state.compassPulseUntil <= state.now) return;
  const { player, exit, now } = state;
  const r = cellRect(cam, player.px, player.py);
  const cx = r.x + r.s / 2, cy = r.y + r.s / 2;
  const angle = Math.atan2(exit.y - player.py, exit.x - player.px);
  const fade = Math.min(1, (state.compassPulseUntil - now) / 500);
  ctx.save();
  ctx.globalAlpha = fade;
  for (let i = 0; i < 3; i++) {
    const ringR = 34 + ((now * 0.09 + i * 46) % 138);
    ctx.strokeStyle = 'rgba(94,234,212,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, ringR, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = '#5eead4';
  ctx.beginPath();
  ctx.moveTo(58, 0); ctx.lineTo(34, -11); ctx.lineTo(40, 0); ctx.lineTo(34, 11);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#99f6e4';
  ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('EXIT →', cx + Math.cos(angle) * 84, cy + Math.sin(angle) * 84 - 8);
}

export function drawParticles(ctx, state, cam) {
  for (const p of state.particles) {
    const r = cellRect(cam, p.x, p.y);
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(r.x + r.s / 2 + p.ox, r.y + r.s / 2 + p.oy, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawMazeScene(ctx, state) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  ctx.clip();
  ctx.fillStyle = '#04100f';
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const cam = cameraFor(state);
  drawFloorAndWalls(ctx, state, cam);
  drawChalkMarks(ctx, state, cam);
  drawCrackedWalls(ctx, state, cam);
  drawGate(ctx, state, cam);
  drawKeyAndPickups(ctx, state, cam);
  drawExitPortal(ctx, state, cam);
  for (const sentry of state.sentries) {
    if (isSeen(state.fog, state.maze, sentry.x, sentry.y)) {
      drawSentry(ctx, sentry, cam, state.now);
    }
  }
  drawParticles(ctx, state, cam);
  drawCartographer(ctx, state, cam);
  drawCompassPulse(ctx, state, cam);
  // Vignette so the dark presses in at the edges.
  const vig = ctx.createRadialGradient(436, 360, 240, 436, 360, 620);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2,10,10,0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  if (state.caughtFlashUntil > state.now) {
    ctx.fillStyle = 'rgba(220,38,38,0.22)';
    ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  }
  ctx.restore();
  return cam;
}
