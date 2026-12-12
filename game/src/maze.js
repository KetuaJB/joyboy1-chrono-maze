// Chrono Maze — procedural labyrinth generation and pathfinding.
// A maze is a grid of cells; each cell knows which of its four walls stand.
// Generation is a randomised depth-first carve (recursive backtracker),
// then a few extra walls are knocked down so routes loop instead of
// forcing one long dead-end slog. Everything is seeded, so a level can
// be replayed exactly and screenshots are reproducible.

export const DIRS = [
  { name: "north", dx: 0, dy: -1, wall: 0, opposite: 2 },
  { name: "east", dx: 1, dy: 0, wall: 1, opposite: 3 },
  { name: "south", dx: 0, dy: 1, wall: 2, opposite: 0 },
  { name: "west", dx: -1, dy: 0, wall: 3, opposite: 1 },
];

// Small, fast, seedable PRNG (mulberry32). Good enough for level layout.
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inside(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

// Can the player walk from (x, y) in direction dir without crossing a wall?
export function canWalk(maze, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (!inside(maze, nx, ny)) return false;
  return !maze.cells[cellIndex(maze, x, y)].walls[dir.wall];
}

export function generateMaze(cols, rows, seed, loopChance) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  const maze = { cols, rows, cells, seed };
  // Recursive backtracker, iterative so big mazes cannot blow the stack.
  const stack = [cells[0]];
  cells[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      return inside(maze, nx, ny) && !cells[cellIndex(maze, nx, ny)].visited;
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(rng() * options.length)];
    const next = cells[cellIndex(maze, current.x + dir.dx, current.y + dir.dy)];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  // Knock down a few interior walls: loops give the sentinel and the
  // player real route choices, and a wrong turn stops being a death march.
  for (const cell of cells) {
    for (const dir of [DIRS[1], DIRS[2]]) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (!inside(maze, nx, ny)) continue;
      if (cell.walls[dir.wall] && rng() < loopChance) {
        cell.walls[dir.wall] = false;
        cells[cellIndex(maze, nx, ny)].walls[dir.opposite] = false;
      }
    }
  }
  return maze;
}

// Breadth-first distances from one cell to everywhere reachable.
export function distanceField(maze, sx, sy) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[cellIndex(maze, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    for (const dir of DIRS) {
      if (!canWalk(maze, x, y, dir)) continue;
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      const i = cellIndex(maze, nx, ny);
      if (dist[i] !== -1) continue;
      dist[i] = dist[cellIndex(maze, x, y)] + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// Shortest path as a list of cells (excluding the start, including the goal).
export function findPath(maze, sx, sy, gx, gy) {
  if (sx === gx && sy === gy) return [];
  const prev = new Map();
  const seen = new Set([cellIndex(maze, sx, sy)]);
  const queue = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    for (const dir of DIRS) {
      if (!canWalk(maze, x, y, dir)) continue;
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      const i = cellIndex(maze, nx, ny);
      if (seen.has(i)) continue;
      seen.add(i);
      prev.set(i, { x, y });
      if (nx === gx && ny === gy) {
        const path = [{ x: gx, y: gy }];
        let cursor = { x: gx, y: gy };
        while (!(cursor.x === sx && cursor.y === sy)) {
          cursor = prev.get(cellIndex(maze, cursor.x, cursor.y));
          if (cursor.x !== sx || cursor.y !== sy) path.unshift(cursor);
        }
        return path;
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

// Pick well-spread landmark cells: far from the start and far from each
// other, so the three relic keys force a real tour of the labyrinth.
export function pickLandmarks(maze, start, count, rng, avoid) {
  const fromStart = distanceField(maze, start.x, start.y);
  const blocked = new Set((avoid || []).map((p) => cellIndex(maze, p.x, p.y)));
  blocked.add(cellIndex(maze, start.x, start.y));
  const candidates = maze.cells
    .filter((c) => !blocked.has(cellIndex(maze, c.x, c.y)))
    .map((c) => ({ x: c.x, y: c.y, depth: fromStart[cellIndex(maze, c.x, c.y)] }))
    .filter((c) => c.depth > 4)
    .sort((a, b) => b.depth - a.depth);
  const picked = [];
  const pool = candidates.slice(0, Math.max(count * 40, 90));
  while (picked.length < count && pool.length > 0) {
    // Score by depth plus a heavy spread term, so the three relic keys
    // land in different wings of the labyrinth instead of clustering in
    // whichever corner happens to be deepest.
    let best = null;
    let bestScore = -1;
    for (const cand of pool) {
      let spread = 999;
      for (const p of picked) {
        spread = Math.min(spread, Math.abs(p.x - cand.x) + Math.abs(p.y - cand.y));
      }
      if (picked.length === 0) spread = 0;
      const score = cand.depth * 0.55 + spread * 2.6 + rng() * 3;
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    picked.push({ x: best.x, y: best.y });
    const at = pool.indexOf(best);
    pool.splice(at, 1);
  }
  return picked;
}

// The farthest reachable cell from a point: where the time gate stands.
export function farthestCell(maze, sx, sy, avoid) {
  const dist = distanceField(maze, sx, sy);
  const blocked = new Set((avoid || []).map((p) => cellIndex(maze, p.x, p.y)));
  let best = { x: sx, y: sy };
  let bestDist = -1;
  for (const cell of maze.cells) {
    const i = cellIndex(maze, cell.x, cell.y);
    if (blocked.has(i)) continue;
    if (dist[i] > bestDist) {
      bestDist = dist[i];
      best = { x: cell.x, y: cell.y };
    }
  }
  return best;
}
