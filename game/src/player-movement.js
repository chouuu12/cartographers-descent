// player-movement.js — grid movement with a smooth glide between
// cells. A step answers at once (the glide starts the same frame the
// key lands), holding a direction keeps walking, and walking into a
// wall gives a short bump shake so a dead end is felt, not just seen.

import { hasWall } from './maze-generator.js';

export function createPlayer(start) {
  return {
    x: start.x, y: start.y,
    px: start.x, py: start.y,
    fromX: start.x, fromY: start.y,
    moveT: 1, facing: 'east',
    bumpUntil: 0, bumpDir: null,
    queuedDir: null,
  };
}

export function playerIsGliding(player) {
  return player.moveT < 1;
}

// Returns 'moved', 'bumped', 'gate-locked' or 'busy'.
export function tryStep(player, maze, gate, dir, nowMs) {
  if (playerIsGliding(player)) {
    player.queuedDir = dir;
    return 'busy';
  }
  player.facing = dir.name;
  const nx = player.x + dir.dx, ny = player.y + dir.dy;
  if (hasWall(maze, player.x, player.y, dir)) {
    player.bumpUntil = nowMs + 140;
    player.bumpDir = dir;
    return 'bumped';
  }
  if (!gate.open && nx === gate.x && ny === gate.y) {
    player.bumpUntil = nowMs + 180;
    player.bumpDir = dir;
    return 'gate-locked';
  }
  player.fromX = player.x; player.fromY = player.y;
  player.x = nx; player.y = ny;
  player.moveT = 0;
  return 'moved';
}

export function updatePlayerMotion(player, dtMs, oilEmpty) {
  if (player.moveT >= 1) {
    player.px = player.x; player.py = player.y;
    return false;
  }
  const glideMs = oilEmpty ? 210 : 145;
  player.moveT = Math.min(1, player.moveT + dtMs / glideMs);
  const t = player.moveT;
  const ease = 1 - Math.pow(1 - t, 2);
  player.px = player.fromX + (player.x - player.fromX) * ease;
  player.py = player.fromY + (player.y - player.fromY) * ease;
  return player.moveT >= 1;
}

export function bumpOffset(player, nowMs) {
  if (nowMs >= player.bumpUntil || !player.bumpDir) return { x: 0, y: 0 };
  const left = (player.bumpUntil - nowMs) / 160;
  const push = Math.sin(left * Math.PI) * 0.14;
  return { x: player.bumpDir.dx * push, y: player.bumpDir.dy * push };
}
