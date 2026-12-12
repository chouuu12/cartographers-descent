// maze-generator.js — seeded maze carving and placement. A recursive
// backtracker cuts the labyrinth, a braid pass knocks out extra walls
// so loops exist, then the exit, brass key, locked gate, shards, oil
// flasks and cracked walls are placed by breadth-first distance so the
// key is always reachable before the gate that needs it.

export const WALL = { N: 1, E: 2, S: 4, W: 8 };
export const DIRS = [
  { dx: 0, dy: -1, wall: WALL.N, opposite: WALL.S, name: 'north' },
  { dx: 1, dy: 0, wall: WALL.E, opposite: WALL.W, name: 'east' },
  { dx: 0, dy: 1, wall: WALL.S, opposite: WALL.N, name: 'south' },
  { dx: -1, dy: 0, wall: WALL.W, opposite: WALL.E, name: 'west' },
];

export function seededRandom(seed) {
  let state = (seed * 2654435761) >>> 0;
  return function nextRandom() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export function cellIndex(maze, x, y) { return y * maze.cols + x; }
export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}
export function hasWall(maze, x, y, dir) {
  return (maze.walls[cellIndex(maze, x, y)] & dir.wall) !== 0;
}

function carvePassages(maze, rand) {
  const visited = new Uint8Array(maze.cols * maze.rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (options.length === 0) { stack.pop(); continue; }
    const dir = options[Math.floor(rand() * options.length)];
    const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
    maze.walls[cellIndex(maze, cur.x, cur.y)] &= ~dir.wall;
    maze.walls[cellIndex(maze, nx, ny)] &= ~dir.opposite;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
}

function braidLoops(maze, rand, braidChance) {
  // Knock out a share of interior walls so the maze has loops: a wrong
  // turn can loop back instead of always dead-ending, and sentries can
  // be dodged around a block.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      for (const dir of [DIRS[1], DIRS[2]]) {
        const nx = x + dir.dx, ny = y + dir.dy;
        if (!inBounds(maze, nx, ny)) continue;
        if (hasWall(maze, x, y, dir) && rand() < braidChance) {
          maze.walls[cellIndex(maze, x, y)] &= ~dir.wall;
          maze.walls[cellIndex(maze, nx, ny)] &= ~dir.opposite;
        }
      }
    }
  }
}

export function bfsDistances(maze, start, blocked) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const prev = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [cellIndex(maze, start.x, start.y)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % maze.cols, cy = Math.floor(cur / maze.cols);
    for (const dir of DIRS) {
      if (hasWall(maze, cx, cy, dir)) continue;
      const nx = cx + dir.dx, ny = cy + dir.dy;
      if (!inBounds(maze, nx, ny)) continue;
      const ni = cellIndex(maze, nx, ny);
      if (dist[ni] !== -1) continue;
      if (blocked && blocked.has(ni)) continue;
      dist[ni] = dist[cur] + 1;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, prev };
}

export function bfsPath(maze, start, goal, blocked) {
  const { dist, prev } = bfsDistances(maze, start, blocked);
  const goalIndex = cellIndex(maze, goal.x, goal.y);
  if (dist[goalIndex] === -1) return null;
  const path = [];
  for (let at = goalIndex; at !== -1; at = prev[at]) {
    path.push({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
  }
  return path.reverse();
}

function farthestCell(maze, dist, taken) {
  let best = null, bestDist = -1;
  for (let i = 0; i < dist.length; i++) {
    if (dist[i] > bestDist && !taken.has(i)) {
      bestDist = dist[i];
      best = { x: i % maze.cols, y: Math.floor(i / maze.cols) };
    }
  }
  return best;
}

function scatter(maze, rand, dist, count, minDist, taken) {
  const spots = [];
  const candidates = [];
  for (let i = 0; i < dist.length; i++) {
    if (dist[i] >= minDist && !taken.has(i)) candidates.push(i);
  }
  while (spots.length < count && candidates.length > 0) {
    const pick = candidates.splice(Math.floor(rand() * candidates.length), 1)[0];
    taken.add(pick);
    spots.push({ x: pick % maze.cols, y: Math.floor(pick / maze.cols) });
  }
  return spots;
}

export function generateMaze(config, seedOverride) {
  const rand = seededRandom(seedOverride ?? config.seed);
  const maze = {
    cols: config.cols, rows: config.rows,
    walls: new Uint8Array(config.cols * config.rows).fill(15),
  };
  carvePassages(maze, rand);
  braidLoops(maze, rand, config.braid);

  const start = { x: 0, y: config.rows - 1 };
  const fromStart = bfsDistances(maze, start, null);
  const taken = new Set([cellIndex(maze, start.x, start.y)]);
  const exit = farthestCell(maze, fromStart.dist, taken);
  taken.add(cellIndex(maze, exit.x, exit.y));

  // The gate stands on the true path to the exit, about two thirds in,
  // so the run always has a locked middle. The key hides in the
  // farthest reachable pocket on the near side of that gate.
  const truePath = bfsPath(maze, start, exit, null);
  // Prefer a gate cell that truly seals the exit (blocking it leaves
  // no way through despite the braid loops), searching outward from
  // the two-thirds mark of the true path.
  let gateAt = truePath[Math.floor(truePath.length * 0.62)];
  const mid = Math.floor(truePath.length * 0.62);
  for (let offset = 0; offset < truePath.length; offset++) {
    let sealed = false;
    for (const idx of [mid + offset, mid - offset]) {
      if (idx < truePath.length * 0.3 || idx > truePath.length * 0.82) continue;
      const candidate = truePath[idx];
      const blocked = new Set([cellIndex(maze, candidate.x, candidate.y)]);
      if (!bfsPath(maze, start, exit, blocked)) {
        gateAt = candidate;
        sealed = true;
        break;
      }
    }
    if (sealed) break;
  }
  const gate = { x: gateAt.x, y: gateAt.y, open: false };
  taken.add(cellIndex(maze, gate.x, gate.y));
  const nearSide = bfsDistances(maze, start,
    new Set([cellIndex(maze, gate.x, gate.y)]));
  const key = farthestCell(maze, nearSide.dist, taken);
  taken.add(cellIndex(maze, key.x, key.y));

  const shards = scatter(maze, rand, fromStart.dist, config.shards, 6, taken)
    .map((s) => ({ ...s, taken: false }));
  const flasks = scatter(maze, rand, fromStart.dist, 3, 8, taken)
    .map((s) => ({ ...s, taken: false }));
  const toolCaches = scatter(maze, rand, fromStart.dist, 3, 5, taken)
    .map((s, i) => ({ ...s, taken: false, kind: ['chalk', 'charge', 'chalk'][i] }));

  // Cracked walls: interior walls a powder charge can blow open,
  // chosen away from the start so they reward exploration.
  const cracked = [];
  let guard = 0;
  while (cracked.length < config.cracked && guard++ < 400) {
    const x = Math.floor(rand() * maze.cols);
    const y = Math.floor(rand() * maze.rows);
    const dir = DIRS[Math.floor(rand() * 4)];
    const nx = x + dir.dx, ny = y + dir.dy;
    if (!inBounds(maze, nx, ny) || !hasWall(maze, x, y, dir)) continue;
    if (fromStart.dist[cellIndex(maze, x, y)] < 5) continue;
    if (cracked.some((c) => c.x === x && c.y === y && c.dir === dir)) continue;
    cracked.push({ x, y, dir, blown: false });
  }

  return { maze, start, exit, gate, key: { ...key, taken: false },
    shards, flasks, toolCaches, cracked, truePath };
}

export function blowCrackedWall(maze, crack) {
  const nx = crack.x + crack.dir.dx, ny = crack.y + crack.dir.dy;
  maze.walls[cellIndex(maze, crack.x, crack.y)] &= ~crack.dir.wall;
  maze.walls[cellIndex(maze, nx, ny)] &= ~crack.dir.opposite;
  crack.blown = true;
}
