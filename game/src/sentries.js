// sentries.js — the lantern thieves who patrol the deep levels. Each
// sentry walks the corridors with a simple rule: keep going if you
// can, prefer turns that bring you nearer the lantern glow when it is
// close, otherwise wander. Being caught costs time, not the run: you
// wake at the last checkpoint with ten seconds added to the clock.

import { DIRS, bfsDistances, cellIndex, hasWall, inBounds, seededRandom } from './maze-generator.js';

export function spawnSentries(maze, count, start, exit, seed) {
  const rand = seededRandom(seed * 7 + 13);
  const { dist } = bfsDistances(maze, start, null);
  const far = [];
  for (let i = 0; i < dist.length; i++) {
    const x = i % maze.cols, y = Math.floor(i / maze.cols);
    if (dist[i] > maze.cols * 0.7 && !(x === exit.x && y === exit.y)) far.push({ x, y });
  }
  const sentries = [];
  for (let n = 0; n < count && far.length > 0; n++) {
    const spot = far.splice(Math.floor(rand() * far.length), 1)[0];
    sentries.push({
      x: spot.x, y: spot.y, px: spot.x, py: spot.y,
      fromX: spot.x, fromY: spot.y, moveT: 1, dir: null,
      nextStepAt: 0, rand: seededRandom(seed + n * 101),
    });
  }
  return sentries;
}

function openNeighbours(maze, x, y, gate) {
  const options = [];
  for (const dir of DIRS) {
    if (hasWall(maze, x, y, dir)) continue;
    const nx = x + dir.dx, ny = y + dir.dy;
    if (!inBounds(maze, nx, ny)) continue;
    if (!gate.open && nx === gate.x && ny === gate.y) continue;
    options.push({ x: nx, y: ny, dir });
  }
  return options;
}

export function stepSentry(sentry, maze, gate, player, nowMs) {
  if (nowMs < sentry.nextStepAt) return;
  sentry.nextStepAt = nowMs + 620;
  const options = openNeighbours(maze, sentry.x, sentry.y, gate);
  if (options.length === 0) return;
  const backtrack = options.filter(
    (o) => !(o.x === sentry.fromX && o.y === sentry.fromY));
  const pool = backtrack.length > 0 ? backtrack : options;

  const scentRange = 6;
  const playerDist = Math.abs(player.x - sentry.x) + Math.abs(player.y - sentry.y);
  let choice;
  if (playerDist <= scentRange) {
    // The glow is near: close in, but imperfectly — a sentry picks the
    // best step only most of the time, so a sharp turn still shakes it.
    const sorted = [...pool].sort((a, b) =>
      (Math.abs(player.x - a.x) + Math.abs(player.y - a.y))
      - (Math.abs(player.x - b.x) + Math.abs(player.y - b.y)));
    choice = sentry.rand() < 0.78 ? sorted[0]
      : pool[Math.floor(sentry.rand() * pool.length)];
  } else {
    choice = pool[Math.floor(sentry.rand() * pool.length)];
  }
  sentry.fromX = sentry.x; sentry.fromY = sentry.y;
  sentry.x = choice.x; sentry.y = choice.y;
  sentry.dir = choice.dir;
  sentry.moveT = 0;
}

export function updateSentryMotion(sentry, dtMs) {
  if (sentry.moveT < 1) {
    sentry.moveT = Math.min(1, sentry.moveT + dtMs / 380);
    const t = sentry.moveT;
    const ease = t * t * (3 - 2 * t);
    sentry.px = sentry.fromX + (sentry.x - sentry.fromX) * ease;
    sentry.py = sentry.fromY + (sentry.y - sentry.fromY) * ease;
  } else {
    sentry.px = sentry.x; sentry.py = sentry.y;
  }
}

export function sentryCaughtPlayer(sentry, player) {
  return sentry.x === player.x && sentry.y === player.y;
}

export function sentryCellKey(maze, sentry) {
  return cellIndex(maze, sentry.x, sentry.y);
}
