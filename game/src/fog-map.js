// fog-map.js — the cartographer's chart: cells the lantern has lit are
// inked onto the parchment minimap and stay there. The map fills as
// you go, which is the whole point of descending with a pen.

import { DIRS, cellIndex, hasWall, inBounds } from './maze-generator.js';

export function createFog(maze) {
  return {
    seen: new Uint8Array(maze.cols * maze.rows),
    chalkMarks: new Set(),
    seenCount: 0,
  };
}

export function revealAround(fog, maze, cx, cy, radius) {
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (!inBounds(maze, x, y)) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d > radius + 0.4) continue;
      const i = cellIndex(maze, x, y);
      if (!fog.seen[i]) { fog.seen[i] = 1; fog.seenCount++; }
    }
  }
}

export function isSeen(fog, maze, x, y) {
  return inBounds(maze, x, y) && fog.seen[cellIndex(maze, x, y)] === 1;
}

export function chartedPercent(fog, maze) {
  return Math.round((fog.seenCount / (maze.cols * maze.rows)) * 100);
}

// Draws the parchment chart inside the rect. Explored corridors are
// inked teal, walls are dark strokes, chalk marks are white crosses,
// the exit is a green-gold star once charted (or while the compass
// pulse rings), and the cartographer is a gold dot with a halo.
export function drawMinimap(ctx, state, rect) {
  const { maze, fog, player, exit, key, gate } = state;
  ctx.save();
  ctx.fillStyle = '#e8d9b0';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.strokeStyle = '#8a6d3b';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#5a4322';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`CHART — ${chartedPercent(fog, maze)}% inked`, rect.x + 14, rect.y + 24);

  const pad = 16, top = 36;
  const cw = (rect.w - pad * 2) / maze.cols;
  const ch = (rect.h - top - 14) / maze.rows;
  const cell = Math.min(cw, ch);
  const ox = rect.x + (rect.w - cell * maze.cols) / 2;
  const oy = rect.y + top + (rect.h - top - 14 - cell * maze.rows) / 2;

  ctx.fillStyle = '#d9c48f';
  ctx.fillRect(ox, oy, cell * maze.cols, cell * maze.rows);

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (isSeen(fog, maze, x, y)) {
        ctx.fillStyle = '#2e6f6a';
        ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
      } else if ((x + y) % 2 === 0) {
        // Unmapped parchment: a faint checker so blank chart reads as
        // "not yet drawn", not as empty panel.
        ctx.fillStyle = 'rgba(138,109,59,0.13)';
        ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
      }
    }
  }
  ctx.strokeStyle = 'rgba(90,67,34,0.55)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(ox, oy, cell * maze.cols, cell * maze.rows);
  ctx.strokeStyle = '#173a3a';
  ctx.lineWidth = Math.max(1.4, cell * 0.22);
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!isSeen(fog, maze, x, y)) continue;
      for (const dir of DIRS) {
        if (!hasWall(maze, x, y, dir)) continue;
        const px = ox + x * cell, py = oy + y * cell;
        if (dir.name === 'north') { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
        if (dir.name === 'south') { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
        if (dir.name === 'west') { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
        if (dir.name === 'east') { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      }
    }
  }
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  for (const mark of fog.chalkMarks) {
    const mx = mark % maze.cols, my = Math.floor(mark / maze.cols);
    const px = ox + (mx + 0.5) * cell, py = oy + (my + 0.5) * cell;
    const s = cell * 0.32;
    ctx.beginPath();
    ctx.moveTo(px - s, py - s); ctx.lineTo(px + s, py + s);
    ctx.moveTo(px + s, py - s); ctx.lineTo(px - s, py + s);
    ctx.stroke();
  }

  if (isSeen(fog, maze, gate.x, gate.y) && !gate.open) {
    ctx.fillStyle = '#b0413e';
    ctx.fillRect(ox + gate.x * cell + 1, oy + gate.y * cell + 1, cell - 2, cell - 2);
  }
  if (!key.taken && isSeen(fog, maze, key.x, key.y)) {
    ctx.fillStyle = '#e9b949';
    ctx.beginPath();
    ctx.arc(ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, cell * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a5a12'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  const pulseOn = state.compassPulseUntil > state.now;
  if (isSeen(fog, maze, exit.x, exit.y) || pulseOn) {
    drawExitStar(ctx, ox + (exit.x + 0.5) * cell, oy + (exit.y + 0.5) * cell, cell * 0.62);
  }

  const px = ox + (player.px + 0.5) * cell;
  const py = oy + (player.py + 0.5) * cell;
  ctx.fillStyle = 'rgba(233,185,73,0.35)';
  ctx.beginPath(); ctx.arc(px, py, cell * 0.95, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6c453';
  ctx.beginPath(); ctx.arc(px, py, Math.max(3, cell * 0.36), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5a4322'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}

export function drawExitStar(ctx, cx, cy, r) {
  ctx.save();
  ctx.fillStyle = '#37e08b';
  ctx.strokeStyle = '#0d5c36';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const x = cx + Math.cos(angle) * rad, y = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
