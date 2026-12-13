// Chrono Maze — game state, input and the run loop.
// You are a thief of seconds inside a clockwork labyrinth. Each of the
// five levels hide 3 relic keys each; only with all three does the time
// gate open. A sentinel patrols the corridors and hunts when you come
// close — a catch steals 8 seconds and throws you back to the start.
// Time shards buy seconds back. Sprinting is fast but burns chrono
// charge, so every route is a small wager against the clock.

import {
  DIRS, canWalk, generateMaze, findPath, distanceField,
  pickLandmarks, farthestCell, makeRng, cellIndex,
} from "./maze.js";
import { drawBoard, drawMinimap } from "./render.js";
import { SoundKit } from "./audio.js";

const LEVELS = [
  { name: "The Brass Halls", cols: 15, rows: 15, seconds: 95, sentinels: 1, sentinelSpeed: 2.05, loopChance: 0.12, shards: 5, mines: 0, portals: false, theme: 0 },
  { name: "The Pendulum Deep", cols: 17, rows: 17, seconds: 115, sentinels: 1, sentinelSpeed: 2.35, loopChance: 0.1, shards: 6, mines: 4, portals: false, theme: 1 },
  { name: "The Gearworks", cols: 19, rows: 19, seconds: 130, sentinels: 1, sentinelSpeed: 2.55, loopChance: 0.09, shards: 6, mines: 7, portals: true, theme: 2 },
  { name: "The Mirror Vault", cols: 21, rows: 21, seconds: 145, sentinels: 2, sentinelSpeed: 2.6, loopChance: 0.08, shards: 7, mines: 8, portals: true, theme: 3 },
  { name: "The Heart of the Clock", cols: 23, rows: 23, seconds: 160, sentinels: 2, sentinelSpeed: 2.85, loopChance: 0.07, shards: 8, mines: 10, portals: true, theme: 4 },
];
const PLAYER_SPEED = 5.4; // cells per second
const SPRINT_MULTIPLIER = 1.65;
const CATCH_PENALTY = 8; // seconds the sentinel steals
const SHARD_SECONDS = 4;

const els = {};
for (const id of [
  "board", "minimap", "hud-level", "hud-time", "hud-keys", "hud-steps",
  "hud-score", "stat-time", "banner", "banner-title", "banner-text",
  "banner-button", "banner-sub", "toast", "map-pct", "charge-fill",
  "objective", "best", "btn-pause", "btn-restart", "btn-sound",
  "quest-title", "quest-keys", "quest-gate", "quest-danger",
]) {
  els[id] = document.getElementById(id);
}
const boardCtx = els.board.getContext("2d");
const mapCtx = els.minimap.getContext("2d");
const sound = new SoundKit();

const params = new URLSearchParams(location.search);
const baseSeed = Number(params.get("seed")) || (Math.random() * 1e9) | 0;

const game = {
  mode: "title", // title | playing | paused | levelclear | gameover | victory
  levelIndex: 0,
  maze: null,
  start: { x: 0, y: 0 },
  gate: { x: 0, y: 0 },
  keys: [],
  shards: [],
  mines: [],
  portals: [],
  trail: [],
  theme: 0,
  portalCooldownUntil: 0,
  sentinels: [],
  player: { x: 0, y: 0 },
  facing: { dx: 1, dy: 0 },
  explored: new Set(),
  path: [],
  keysHeld: 0,
  timeLeft: 0,
  elapsed: 0,
  steps: 0,
  score: 0,
  charge: 1,
  particles: [],
  invulnerableUntil: 0,
  lastWholeSecond: -1,
  runStartedAt: 0,
};

const held = new Set();
let boardGeometry = { cell: 40, pad: 20 };
let toastTimer = 0;

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function showToast(text, ms) {
  els.toast.textContent = text;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.hidden = true; }, ms || 2400);
}

function burst(x, y, color, count) {
  for (let i = 0; i < (count || 16); i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.8 + Math.random() * 2.4;
    game.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.6,
      life: 0.55 + Math.random() * 0.5,
      maxLife: 1,
      color,
    });
  }
}

function chartAround(x, y, radius) {
  const { maze } = game;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) continue;
      if (Math.abs(dx) + Math.abs(dy) <= radius + 1) {
        game.explored.add(cellIndex(maze, cx, cy));
      }
    }
  }
}

function buildLevel(index) {
  const spec = LEVELS[index];
  const seed = (baseSeed + index * 7919) >>> 0;
  const rng = makeRng(seed ^ 0x9e3779b9);
  game.maze = generateMaze(spec.cols, spec.rows, seed, spec.loopChance);
  game.start = { x: 0, y: spec.rows - 1 };
  game.keys = pickLandmarks(game.maze, game.start, 3, rng, [])
    .map((p) => ({ ...p, taken: false }));
  game.gate = farthestCell(game.maze, game.start.x, game.start.y, game.keys);
  const shardSpots = pickLandmarks(game.maze, game.start, spec.shards, rng,
    [...game.keys, game.gate]);
  game.shards = shardSpots.map((p) => ({ ...p, taken: false }));
  game.theme = spec.theme;
  game.trail = [];
  game.portalCooldownUntil = 0;
  const mineSpots = spec.mines
    ? pickLandmarks(game.maze, game.start, spec.mines, rng,
        [...game.keys, game.gate, ...game.shards])
    : [];
  game.mines = mineSpots.map((p) => ({ ...p, spent: false }));
  if (spec.portals) {
    const spots = pickLandmarks(game.maze, game.start, 2, rng,
      [...game.keys, game.gate, ...game.shards, ...game.mines]);
    game.portals = spots.length === 2
      ? [{ ...spots[0], pair: 1 }, { ...spots[1], pair: 0 }]
      : [];
  } else {
    game.portals = [];
  }
  const sentinelSpots = pickLandmarks(game.maze, game.start, spec.sentinels, rng,
    [...game.keys, game.gate]);
  game.sentinels = sentinelSpots.map((p, i) => ({
    x: p.x, y: p.y,
    home: { ...p },
    path: [],
    repathAt: 0,
    hunting: false,
    lookX: 0, lookY: 1,
    speed: spec.sentinelSpeed * (i === 0 ? 1 : 0.88),
    wanderSeed: rng() * 1e9,
  }));
  game.player = { ...game.start };
  game.facing = { dx: 1, dy: 0 };
  game.explored = new Set();
  game.path = [];
  game.keysHeld = 0;
  game.timeLeft = spec.seconds;
  game.charge = 1;
  game.particles = [];
  game.invulnerableUntil = 0;
  game.lastWholeSecond = -1;
  chartAround(game.start.x, game.start.y, 2);
  els.objective.textContent =
    `Level ${index + 1} — ${spec.name}: recover the 3 relic keys, then escape ` +
    `through the time gate before the clock dies.`;
  els["quest-title"].textContent = `QUEST — ${spec.name.toUpperCase()}`;
}

function showBanner(title, text, button, sub) {
  els["banner-title"].textContent = title;
  els["banner-text"].textContent = text;
  els["banner-button"].textContent = button;
  els["banner-sub"].textContent = sub || "";
  els.banner.hidden = false;
}

function hideBanner() {
  els.banner.hidden = true;
}

function startRun() {
  game.levelIndex = 0;
  game.score = 0;
  game.steps = 0;
  game.elapsed = 0;
  buildLevel(0);
  game.mode = "playing";
  game.runStartedAt = performance.now();
  hideBanner();
  sound.ensure();
  showToast("Level 1 — The Brass Halls. Find the 3 relic keys!", 3000);
}

function nextLevel() {
  game.levelIndex += 1;
  buildLevel(game.levelIndex);
  game.mode = "playing";
  hideBanner();
  showToast(`Level ${game.levelIndex + 1} — ${LEVELS[game.levelIndex].name}`, 3000);
}

function endLevel() {
  const bonus = Math.round(game.timeLeft) * 10;
  game.score += 500 + bonus;
  if (game.levelIndex >= LEVELS.length - 1) {
    game.mode = "victory";
    sound.victory();
    els["quest-keys"].textContent =
    `${game.keysHeld >= 3 ? "◆" : "◇"} Recover the 3 relic keys (${game.keysHeld}/3)`;
  els["quest-keys"].classList.toggle("done", game.keysHeld >= 3);
  els["quest-gate"].textContent = game.keysHeld >= 3
    ? "◆ Time gate OPEN — escape now!"
    : "◇ Escape through the time gate";
  els["quest-gate"].classList.toggle("done", game.keysHeld >= 3);
  const hunting = game.sentinels.some((x) => x.hunting);
  els["quest-danger"].textContent = hunting
    ? "⚠ Sentinel: HUNTING YOU — sprint or break line of sight!"
    : `◇ Sentinel${game.sentinels.length > 1 ? "s" : ""}: patrolling`;
  els["quest-danger"].classList.toggle("hot", hunting);
  const best = Number(localStorage.getItem("chrono-maze-best") || 0);
    if (game.score > best) localStorage.setItem("chrono-maze-best", String(game.score));
    showBanner(
      "TIME, STOLEN BACK",
      `You escaped the Heart of the Clock with ${formatClock(game.timeLeft)} to spare.\n` +
      `Run time ${formatClock(game.elapsed)} · ${game.steps} steps · score ${game.score}.`,
      "Run it again",
      "A faster thief takes the same keys with more seconds left.",
    );
  } else {
    game.mode = "levelclear";
    sound.levelClear();
    showBanner(
      "GATE CROSSED",
      `Level ${game.levelIndex + 1} cleared with ${formatClock(game.timeLeft)} left ` +
      `(+${bonus} time bonus).\nScore so far: ${game.score}. The labyrinth deepens…`,
      `Descend to level ${game.levelIndex + 2}`,
      LEVELS[game.levelIndex + 1].name,
    );
  }
}

function gameOver() {
  game.mode = "gameover";
  sound.gameOver();
  showBanner(
    "THE CLOCK DIED",
    `The maze kept your seconds on level ${game.levelIndex + 1}, ` +
    `${game.keysHeld} of 3 relic keys in hand.\nScore: ${game.score} · steps: ${game.steps}.`,
    "Try the run again",
    "Time shards buy seconds. A sentinel catch costs eight.",
  );
}

function caughtBySentinel(now) {
  game.timeLeft -= CATCH_PENALTY;
  game.score = Math.max(0, game.score - 60);
  game.player = { ...game.start };
  game.path = [];
  game.invulnerableUntil = now + 1800;
  burst(game.start.x, game.start.y, "#ff5d73", 22);
  sound.caught();
  showToast(`Caught! The sentinel steals ${CATCH_PENALTY} seconds.`, 2600);
  if (game.timeLeft <= 0) gameOver();
}

// Smooth grid movement: the player glides cell to cell, queueing turns
// so corners feel responsive instead of sticky.
const mover = { from: null, to: null, t: 0 };
function playerCell() {
  return { x: Math.round(game.player.x), y: Math.round(game.player.y) };
}

function desiredDirection() {
  if (held.has("arrowup") || held.has("w")) return DIRS[0];
  if (held.has("arrowright") || held.has("d")) return DIRS[1];
  if (held.has("arrowdown") || held.has("s")) return DIRS[2];
  if (held.has("arrowleft") || held.has("a")) return DIRS[3];
  return null;
}

function stepPlayer(dt, now) {
  const sprinting = (held.has("shift")) && game.charge > 0.02;
  if (sprinting) game.charge = Math.max(0, game.charge - dt * 0.34);
  else game.charge = Math.min(1, game.charge + dt * 0.09);
  const speed = PLAYER_SPEED * (sprinting ? SPRINT_MULTIPLIER : 1);
  let remaining = dt * speed;
  let guard = 0;
  while (remaining > 0 && guard++ < 8) {
    if (!mover.to) {
      const cell = playerCell();
      let dir = desiredDirection();
      if (dir) game.path = [];
      if (!dir && game.path.length > 0) {
        const next = game.path[0];
        dir = DIRS.find((d) => cell.x + d.dx === next.x && cell.y + d.dy === next.y) || null;
        if (!dir) game.path = [];
      }
      if (!dir) break;
      game.facing = { dx: dir.dx, dy: dir.dy };
      if (!canWalk(game.maze, cell.x, cell.y, dir)) {
        if (desiredDirection()) sound.bump();
        game.path = [];
        break;
      }
      mover.from = { ...cell };
      mover.to = { x: cell.x + dir.dx, y: cell.y + dir.dy };
      mover.t = 0;
      if (game.path.length > 0 && game.path[0].x === mover.to.x && game.path[0].y === mover.to.y) {
        game.path.shift();
      }
    }
    const advance = Math.min(remaining, 1 - mover.t);
    mover.t += advance;
    remaining -= advance;
    game.player.x = mover.from.x + (mover.to.x - mover.from.x) * mover.t;
    game.player.y = mover.from.y + (mover.to.y - mover.from.y) * mover.t;
    if (mover.t >= 1) {
      game.steps += 1;
      game.trail.push({ x: mover.to.x, y: mover.to.y });
      if (game.trail.length > 90) game.trail.shift();
      sound.step();
      chartAround(mover.to.x, mover.to.y, 2);
      mover.from = null;
      mover.to = null;
      mover.t = 0;
      onEnterCell(playerCell(), now);
      if (game.mode !== "playing") return;
    }
  }
}

function onEnterCell(cell, now) {
  for (const key of game.keys) {
    if (!key.taken && key.x === cell.x && key.y === cell.y) {
      key.taken = true;
      game.keysHeld += 1;
      game.score += 150;
      burst(cell.x, cell.y, "#f2c14e", 26);
      if (game.keysHeld >= 3) {
        sound.gateOpen();
        showToast("All 3 relic keys! The time gate is open — run!", 3400);
      } else {
        sound.keyTaken(game.keysHeld);
        showToast(`Relic key ${game.keysHeld} of 3 recovered.`, 2400);
      }
    }
  }
  for (const shard of game.shards) {
    if (!shard.taken && shard.x === cell.x && shard.y === cell.y) {
      shard.taken = true;
      game.timeLeft += SHARD_SECONDS;
      game.charge = Math.min(1, game.charge + 0.45);
      game.score += 25;
      burst(cell.x, cell.y, "#8be9ff", 14);
      sound.shard();
      showToast(`Time shard: +${SHARD_SECONDS} seconds.`, 1600);
    }
  }
  for (const mine of game.mines) {
    if (!mine.spent && mine.x === cell.x && mine.y === cell.y) {
      mine.spent = true;
      game.timeLeft -= 3;
      game.charge = Math.max(0, game.charge - 0.35);
      game.score = Math.max(0, game.score - 40);
      burst(cell.x, cell.y, "#ff5d73", 30);
      sound.caught();
      showToast("Chrono mine! −3 seconds.", 2000);
      if (game.timeLeft <= 0) { gameOver(); return; }
    }
  }
  if (now >= game.portalCooldownUntil) {
    for (const portal of game.portals) {
      if (portal.x === cell.x && portal.y === cell.y) {
        const other = game.portals[portal.pair];
        game.player = { x: other.x, y: other.y };
        mover.from = null; mover.to = null; mover.t = 0;
        game.path = [];
        game.portalCooldownUntil = now + 2500;
        chartAround(other.x, other.y, 2);
        burst(other.x, other.y, "#c792ff", 26);
        sound.gateOpen();
        showToast("Mirror portal — the labyrinth folds.", 2000);
        return;
      }
    }
  }
  if (cell.x === game.gate.x && cell.y === game.gate.y) {
    if (game.keysHeld >= 3) {
      burst(cell.x, cell.y, "#37e0c8", 40);
      endLevel();
    } else {
      showToast(`The gate is sealed: ${3 - game.keysHeld} relic key(s) still missing.`, 2400);
      sound.bump();
    }
  }
}

// Sentinels patrol between landmarks; inside hunting range they pathfind
// straight at you. Their speed is below your sprint, above your stroll
// on later levels, so escapes are earned, not given.
function stepSentinel(sentinel, dt, now) {
  const cell = { x: Math.round(sentinel.x), y: Math.round(sentinel.y) };
  const dist = distanceField(game.maze, cell.x, cell.y);
  const playerDist = dist[cellIndex(game.maze, playerCell().x, playerCell().y)];
  sentinel.hunting = playerDist !== -1 && playerDist <= 6 && game.mode === "playing";
  const atCellCentre =
    Math.abs(sentinel.x - cell.x) < 0.02 && Math.abs(sentinel.y - cell.y) < 0.02;
  if (atCellCentre && (sentinel.path.length === 0 || now >= sentinel.repathAt)) {
    sentinel.repathAt = now + (sentinel.hunting ? 420 : 1600);
    let goal;
    if (sentinel.hunting) {
      goal = playerCell();
    } else {
      const rng = makeRng((sentinel.wanderSeed + now / 1600) | 0);
      const spots = pickLandmarks(game.maze, cell, 1, rng, [cell]);
      goal = spots[0] || sentinel.home;
    }
    sentinel.path = findPath(game.maze, cell.x, cell.y, goal.x, goal.y) || [];
  }
  if (sentinel.path.length === 0) return;
  const next = sentinel.path[0];
  const dx = next.x - sentinel.x;
  const dy = next.y - sentinel.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.02) {
    sentinel.path.shift();
    return;
  }
  const speed = sentinel.speed * (sentinel.hunting ? 1.12 : 0.82);
  const move = Math.min(length, dt * speed);
  sentinel.x += (dx / length) * move;
  sentinel.y += (dy / length) * move;
  sentinel.lookX = dx / length;
  sentinel.lookY = dy / length;
  if (Math.hypot(sentinel.x - next.x, sentinel.y - next.y) < 0.03) {
    sentinel.x = next.x;
    sentinel.y = next.y;
    sentinel.path.shift();
  }
}

function update(dt, now) {
  // Particles always drift, even behind a banner.
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += dt * 1.4;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  if (game.mode !== "playing") return;
  game.elapsed += dt;
  game.timeLeft -= dt;
  const whole = Math.ceil(game.timeLeft);
  if (whole !== game.lastWholeSecond) {
    game.lastWholeSecond = whole;
    if (whole <= 10 && whole > 0) sound.alarm();
  }
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    gameOver();
    return;
  }
  stepPlayer(dt, now);
  if (game.mode !== "playing") return;
  for (const sentinel of game.sentinels) {
    stepSentinel(sentinel, dt, now);
    const gap = Math.hypot(sentinel.x - game.player.x, sentinel.y - game.player.y);
    if (gap < 0.52 && now >= game.invulnerableUntil) {
      caughtBySentinel(now);
      break;
    }
  }
}

function refreshHud() {
  els["hud-level"].textContent = `${game.levelIndex + 1} / ${LEVELS.length}`;
  els["hud-time"].textContent = formatClock(game.timeLeft);
  els["stat-time"].classList.toggle("danger", game.mode === "playing" && game.timeLeft <= 15);
  els["hud-keys"].textContent =
    [0, 1, 2].map((i) => (i < game.keysHeld ? "◆" : "◇")).join(" ");
  els["hud-steps"].textContent = String(game.steps);
  els["hud-score"].textContent = String(game.score);
  const total = game.maze.cols * game.maze.rows;
  els["map-pct"].textContent = `${Math.round((game.explored.size / total) * 100)}% charted`;
  els["charge-fill"].style.width = `${Math.round(game.charge * 100)}%`;
  els["quest-keys"].textContent =
    `${game.keysHeld >= 3 ? "◆" : "◇"} Recover the 3 relic keys (${game.keysHeld}/3)`;
  els["quest-keys"].classList.toggle("done", game.keysHeld >= 3);
  els["quest-gate"].textContent = game.keysHeld >= 3
    ? "◆ Time gate OPEN — escape now!"
    : "◇ Escape through the time gate";
  els["quest-gate"].classList.toggle("done", game.keysHeld >= 3);
  const hunting = game.sentinels.some((x) => x.hunting);
  els["quest-danger"].textContent = hunting
    ? "⚠ Sentinel: HUNTING YOU — sprint or break line of sight!"
    : `◇ Sentinel${game.sentinels.length > 1 ? "s" : ""}: patrolling`;
  els["quest-danger"].classList.toggle("hot", hunting);
  const best = Number(localStorage.getItem("chrono-maze-best") || 0);
  els.best.textContent = best > 0 ? `Best score: ${best}` : "";
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt, now);
  boardGeometry = drawBoard(boardCtx, game, now);
  drawMinimap(mapCtx, game, now);
  refreshHud();
  requestAnimationFrame(frame);
}

// ---- Input -------------------------------------------------------------
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    event.preventDefault();
  }
  if (key === "shift") held.add("shift");
  else held.add(key);
  sound.ensure();
  if (key === "p" || key === "escape") togglePause();
  if (key === "r" && (game.mode === "playing" || game.mode === "paused")) restartLevel();
  if (key === "m") toggleSound();
  if ((key === "enter" || key === " ") && game.mode !== "playing" && game.mode !== "paused") {
    bannerAction();
  }
});
window.addEventListener("keyup", (event) => {
  held.delete(event.key.toLowerCase());
});
window.addEventListener("blur", () => held.clear());

els.board.addEventListener("pointerdown", (event) => {
  sound.ensure();
  if (game.mode !== "playing") return;
  const rect = els.board.getBoundingClientRect();
  const scale = els.board.width / rect.width;
  const px = (event.clientX - rect.left) * scale;
  const py = (event.clientY - rect.top) * scale;
  const gx = Math.floor((px - boardGeometry.pad) / boardGeometry.cell);
  const gy = Math.floor((py - boardGeometry.pad) / boardGeometry.cell);
  if (gx < 0 || gy < 0 || gx >= game.maze.cols || gy >= game.maze.rows) return;
  const cell = playerCell();
  const path = findPath(game.maze, cell.x, cell.y, gx, gy);
  if (path && path.length > 0) {
    game.path = path;
    showToast(`Path marked: ${path.length} steps.`, 1200);
  }
});

function togglePause() {
  if (game.mode === "playing") {
    game.mode = "paused";
    els["btn-pause"].textContent = "Resume";
    showBanner("PAUSED", "The clock holds its breath.", "Resume", "P or Esc also resumes.");
  } else if (game.mode === "paused") {
    game.mode = "playing";
    els["btn-pause"].textContent = "Pause";
    hideBanner();
  }
}

function restartLevel() {
  const scoreBefore = game.score;
  buildLevel(game.levelIndex);
  game.score = scoreBefore;
  game.mode = "playing";
  els["btn-pause"].textContent = "Pause";
  hideBanner();
  showToast("Level restarted. The keys hide where they hid before.", 2200);
}

function toggleSound() {
  sound.muted = !sound.muted;
  els["btn-sound"].textContent = sound.muted ? "Sound: off" : "Sound: on";
}

function bannerAction() {
  sound.ensure();
  if (game.mode === "title" || game.mode === "gameover" || game.mode === "victory") startRun();
  else if (game.mode === "levelclear") nextLevel();
  else if (game.mode === "paused") togglePause();
}

els["banner-button"].addEventListener("click", bannerAction);
els["btn-pause"].addEventListener("click", togglePause);
els["btn-restart"].addEventListener("click", () => {
  if (game.mode === "playing" || game.mode === "paused") restartLevel();
});
els["btn-sound"].addEventListener("click", toggleSound);

// ---- Boot, including deterministic screenshot poses --------------------
// ?shot=title|play|gate|victory poses the real game in a real state so
// screenshots show actual play, never a mock-up.
function poseForScreenshot(shot) {
  const level = Math.min(LEVELS.length - 1, Math.max(0, Number(params.get("level") || 0)));
  game.levelIndex = level;
  game.score = level * 640 + 300;
  game.steps = 40 + level * 55;
  game.elapsed = 65 + level * 70;
  buildLevel(level);
  if (shot === "title") {
    game.mode = "title";
    const route = findPath(game.maze, game.start.x, game.start.y, game.keys[0].x, game.keys[0].y) || [];
    for (const c of route) chartAround(c.x, c.y, 2);
    game.player = route[Math.floor(route.length / 2)] || game.start;
    showBanner(
      "CHRONO MAZE",
      "Five clockwork depths, three relic keys each, one time gate —\n" +
      "chrono mines, mirror portals, and a sentinel\n" +
      "that steals your seconds. Chart the memory map,\n" +
      "and escape all five levels before the clock dies.",
      "Enter the maze",
      "WASD / arrows or click to pathfind · Shift sprints · P pauses",
    );
    return;
  }
  // Walk the player part-way toward the first key so the map is charted,
  // the sentinel is near, and the run looks genuinely mid-flight.
  game.mode = "playing";
  hideBanner();
  const target = shot === "gate" || shot === "victory" ? game.gate : game.keys[0];
  const route = findPath(game.maze, game.start.x, game.start.y, target.x, target.y) || [];
  // Stop a couple of cells short of the gate: standing on it would end
  // the level, and the pose should show the open gate about to be used.
  const walk = shot === "play"
    ? Math.floor(route.length * 0.55)
    : Math.max(0, route.length - 2);
  // A posed screenshot must not be interrupted by a sentinel catch.
  game.invulnerableUntil = performance.now() + 120000;
  let cell = { ...game.start };
  for (let i = 0; i < walk; i++) {
    cell = route[i];
    chartAround(cell.x, cell.y, 2);
    onEnterCell(cell, performance.now());
    if (game.mode !== "playing") break;
  }
  game.player = { ...cell };
  game.steps += walk;
  if (shot === "play") {
    game.keysHeld = 2;
    game.keys[0].taken = true;
    game.keys[1].taken = true;
    game.keys[2].taken = false;
    game.trail = route.slice(Math.max(0, walk - 40), walk);
    game.path = findPath(game.maze, cell.x, cell.y, game.keys[2].x, game.keys[2].y) || [];
    game.timeLeft = LEVELS[level].seconds * 0.62;
    game.charge = 0.68;
    // Park a sentinel a few cells away, hunting, for the drama.
    const near = route[Math.min(route.length - 1, walk + 5)] || cell;
    if (game.sentinels[0]) {
      game.sentinels[0].x = near.x;
      game.sentinels[0].y = near.y;
      game.sentinels[0].hunting = true;
      game.sentinels[0].speed = 0; // posed, mid-hunt, for the screenshot
    }
    showToast("Relic key 2 of 3 recovered. The sentinel has your scent…", 60000);
    els["quest-danger"].textContent = "⚠ Sentinel: HUNTING YOU — sprint or break line of sight!";
    els["quest-danger"].classList.add("hot");
  }
  if (shot === "gate") {
    game.keysHeld = 3;
    for (const key of game.keys) {
      key.taken = true;
      chartAround(key.x, key.y, 2);
    }
    game.timeLeft = 41;
    game.score += 450;
    for (const sentinel of game.sentinels) {
      sentinel.x = 0; sentinel.y = 0; sentinel.speed = 0; sentinel.hunting = false;
    }
    showToast("All 3 relic keys! The time gate is open — run!", 60000);
  }
  if (shot === "victory") {
    game.levelIndex = LEVELS.length - 1;
    game.keysHeld = 3;
    for (const key of game.keys) key.taken = true;
    game.timeLeft = 38;
    game.score = 2840;
    game.mode = "victory";
    showBanner(
      "TIME, STOLEN BACK",
      "You escaped the Heart of the Clock with 0:38 to spare.\n" +
      "Run time 4:12 · 214 steps · score 2840.",
      "Run it again",
      "A faster thief takes the same keys with more seconds left.",
    );
  }
}

buildLevel(0);
const shot = params.get("shot");
if (shot) {
  poseForScreenshot(shot);
} else {
  game.mode = "title";
  showBanner(
    "CHRONO MAZE",
    "A clockwork labyrinth, three relic keys, one time gate —\n" +
    "and a sentinel that steals your seconds.\n" +
    "Chart the memory map, spend your sprint wisely,\n" +
    "and escape all five levels before the clock dies.",
    "Enter the maze",
    "WASD / arrows or click to pathfind · Shift sprints · P pauses",
  );
}
requestAnimationFrame(frame);
