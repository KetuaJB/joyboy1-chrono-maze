// Chrono Maze — all drawing. The board is a lantern-lit stone labyrinth:
// corridors you have charted glow warm, uncharted ones stay in blue
// shadow, and the relic keys, time gate and sentinel read at a glance.
// The memory map beside it only fills in where your light has been.

// One colour story per depth: brass, pendulum teal, gearworks amber,
// mirror violet, heart-of-the-clock crimson.
const THEMES = [
  { seen: "#7a6fe0", seenAlt: "#877cf0", unseen: "#4a4196", unseenAlt: "#534aa6", edge: "#ffe9a8", edgeDim: "#b7a8ff", bg0: "#4a4196", bg1: "#241d5c" },
  { seen: "#2b9db0", seenAlt: "#35aec2", unseen: "#1c6a7a", unseenAlt: "#227888", edge: "#b8fff2", edgeDim: "#6fd8c8", bg0: "#227888", bg1: "#0f3d4a" },
  { seen: "#c98a3d", seenAlt: "#d99a4d", unseen: "#8a5a24", unseenAlt: "#99662c", edge: "#fff0c0", edgeDim: "#ffcf7d", bg0: "#99662c", bg1: "#4a2c0e" },
  { seen: "#9a63d8", seenAlt: "#aa74e8", unseen: "#653d9e", unseenAlt: "#7148ad", edge: "#f0dcff", edgeDim: "#d0a8ff", bg0: "#7148ad", bg1: "#341a5c" },
  { seen: "#c24d6e", seenAlt: "#d25d7e", unseen: "#84334e", unseenAlt: "#913d5a", edge: "#ffe0ea", edgeDim: "#ff9db8", bg0: "#913d5a", bg1: "#471a2c" },
];
const PALETTE = {
  wall: "#1c1844", gold: "#ffd23e", teal: "#2ee6c8", rose: "#ff4d6d",
  shard: "#aee9ff", ink: "#ffffff",
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFloors(ctx, game, cell, pad) {
  const { maze, explored } = game;
  const theme = THEMES[game.theme || 0];
  for (const c of maze.cells) {
    const seen = explored.has(c.y * maze.cols + c.x);
    const alt = (c.x + c.y) % 2 === 0;
    ctx.fillStyle = seen
      ? (alt ? theme.seen : theme.seenAlt)
      : (alt ? theme.unseen : theme.unseenAlt);
    ctx.fillRect(pad + c.x * cell, pad + c.y * cell, cell + 0.5, cell + 0.5);
  }
  // Faint clock-ring inlay under the start and the gate.
  for (const spot of [game.start, game.gate]) {
    const cx = pad + (spot.x + 0.5) * cell;
    const cy = pad + (spot.y + 0.5) * cell;
    ctx.strokeStyle = "rgba(242,193,78,0.20)";
    ctx.lineWidth = 1.4;
    for (const r of [cell * 0.34, cell * 0.46]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * cell * 0.4, cy + Math.sin(a) * cell * 0.4);
      ctx.lineTo(cx + Math.cos(a) * cell * 0.46, cy + Math.sin(a) * cell * 0.46);
      ctx.stroke();
    }
  }
}

function drawWalls(ctx, game, cell, pad) {
  const { maze, explored } = game;
  ctx.lineCap = "round";
  for (const c of maze.cells) {
    const seen = explored.has(c.y * maze.cols + c.x);
    const x0 = pad + c.x * cell;
    const y0 = pad + c.y * cell;
    const x1 = x0 + cell;
    const y1 = y0 + cell;
    const segments = [
      [x0, y0, x1, y0],
      [x1, y0, x1, y1],
      [x0, y1, x1, y1],
      [x0, y0, x0, y1],
    ];
    for (let w = 0; w < 4; w++) {
      if (!c.walls[w]) continue;
      const [ax, ay, bx, by] = segments[w];
      // Thick dark stone, then a lit top edge so corridors read instantly.
      ctx.strokeStyle = PALETTE.wall;
      ctx.lineWidth = Math.max(6, cell * 0.24);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.strokeStyle = seen ? THEMES[game.theme || 0].edge : THEMES[game.theme || 0].edgeDim;
      ctx.lineWidth = Math.max(2.2, cell * 0.085);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  }
  // Corner studs where walls meet, like rivets on a clock face.
  ctx.fillStyle = "rgba(160,145,255,0.55)";
  const r = Math.max(1.6, cell * 0.05);
  for (let y = 0; y <= maze.rows; y++) {
    for (let x = 0; x <= maze.cols; x++) {
      ctx.beginPath();
      ctx.arc(pad + x * cell, pad + y * cell, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawShard(ctx, x, y, cell, now) {
  const bob = Math.sin(now / 380 + x * 1.7 + y) * cell * 0.05;
  const s = cell * 0.24;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.shadowColor = PALETTE.shard;
  ctx.shadowBlur = 12;
  ctx.fillStyle = PALETTE.shard;
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.5);
  ctx.lineTo(s, 0);
  ctx.lineTo(0, s * 1.5);
  ctx.lineTo(-s, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.8);
  ctx.lineTo(s * 0.45, 0);
  ctx.lineTo(0, s * 0.8);
  ctx.lineTo(-s * 0.45, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawKey(ctx, x, y, cell, now) {
  const bob = Math.sin(now / 420 + x) * cell * 0.06;
  const s = cell * 0.5;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = Math.max(2.4, cell * 0.09);
  // Bow of the key.
  ctx.beginPath();
  ctx.arc(-s * 0.45, -s * 0.45, s * 0.52, 0, Math.PI * 2);
  ctx.stroke();
  // Shaft and teeth, angled like a clock hand.
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-s * 0.08, -s * 0.08);
  ctx.lineTo(s * 0.95, s * 0.95);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s * 0.55, s * 0.55);
  ctx.lineTo(s * 0.98, s * 0.42);
  ctx.moveTo(s * 0.88, s * 0.88);
  ctx.lineTo(s * 1.24, s * 0.7);
  ctx.stroke();
  ctx.restore();
}

function drawGate(ctx, game, cell, pad, now) {
  const { gate, keysHeld } = game;
  const cx = pad + (gate.x + 0.5) * cell;
  const cy = pad + (gate.y + 0.5) * cell;
  const open = keysHeld >= 3;
  const r = cell * 0.56;
  ctx.save();
  ctx.translate(cx, cy);
  // Swirling portal disc.
  const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
  if (open) {
    grad.addColorStop(0, "#d8fff6");
    grad.addColorStop(0.45, PALETTE.teal);
    grad.addColorStop(1, "rgba(13,92,82,0.15)");
  } else {
    grad.addColorStop(0, "#4a4386");
    grad.addColorStop(0.6, "#2a2560");
    grad.addColorStop(1, "rgba(20,18,52,0.2)");
  }
  ctx.shadowColor = open ? PALETTE.teal : "#4a4386";
  ctx.shadowBlur = open ? 26 : 8;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // Rotating rune ring.
  ctx.strokeStyle = open ? "#a7fff2" : "rgba(154,148,200,0.7)";
  ctx.lineWidth = Math.max(1.8, cell * 0.05);
  for (let i = 0; i < 8; i++) {
    const a = now / 1400 + (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, a, a + 0.42);
    ctx.stroke();
  }
  // Three key sockets around the rim; filled sockets glow gold.
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (i / 3) * Math.PI * 2;
    const kx = Math.cos(a) * r * 1.12;
    const ky = Math.sin(a) * r * 1.12;
    ctx.beginPath();
    ctx.arc(kx, ky, cell * 0.085, 0, Math.PI * 2);
    if (i < keysHeld) {
      ctx.fillStyle = PALETTE.gold;
      ctx.shadowColor = PALETTE.gold;
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.strokeStyle = "rgba(232,228,216,0.55)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  // Label so the way out is unmistakable in a screenshot.
  ctx.fillStyle = open ? "#06302a" : "rgba(232,228,216,0.9)";
  ctx.font = `700 ${Math.max(9, cell * 0.26)}px "Avenir Next", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(open ? "EXIT" : "GATE", 0, 1);
  ctx.restore();
}

function drawPlayer(ctx, game, cell, pad, now) {
  const p = game.player;
  const cx = pad + (p.x + 0.5) * cell;
  const cy = pad + (p.y + 0.5) * cell;
  const r = cell * 0.48;
  // Blink only during the brief post-catch grace period, not while a
  // screenshot pose holds a long invulnerability window.
  const blink = game.invulnerableUntil > now &&
    game.invulnerableUntil - now < 2000 && Math.floor(now / 110) % 2 === 0;
  ctx.save();
  ctx.translate(cx, cy);
  if (blink) ctx.globalAlpha = 0.35;
  // Lantern halo.
  const halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, cell * 1.7);
  halo.addColorStop(0, "rgba(255,217,119,0.34)");
  halo.addColorStop(1, "rgba(255,217,119,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, cell * 1.7, 0, Math.PI * 2);
  ctx.fill();
  // Cloaked thief of seconds: gold body, hood, bright face.
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 18;
  const body = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.2, 0, 0, r * 1.15);
  body.addColorStop(0, "#fff3cf");
  body.addColorStop(0.55, PALETTE.gold);
  body.addColorStop(1, "#a86f14");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#241f52";
  ctx.beginPath();
  ctx.arc(0, -r * 0.12, r * 0.58, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  // Eyes look toward travel.
  const lookX = game.facing.dx * r * 0.16;
  const lookY = game.facing.dy * r * 0.16;
  ctx.fillStyle = "#fff8e6";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.24 + lookX, -r * 0.08 + lookY, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#171433";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.24 + lookX * 1.5, -r * 0.08 + lookY * 1.5, r * 0.065, 0, Math.PI * 2);
    ctx.fill();
  }
  // Little clock-hand scarf trailing behind.
  ctx.strokeStyle = PALETTE.teal;
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.lineCap = "round";
  const sway = Math.sin(now / 160) * r * 0.18;
  ctx.beginPath();
  ctx.moveTo(-game.facing.dx * r * 0.7, r * 0.55);
  ctx.quadraticCurveTo(
    -game.facing.dx * r * 1.25 + sway,
    r * 0.95,
    -game.facing.dx * r * 1.55 - sway,
    r * 1.25,
  );
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${Math.max(11, cell * 0.34)}px "Avenir Next", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("YOU", 0, -r * 1.35);
  ctx.restore();
}

function drawSentinel(ctx, sentinel, cell, pad, now) {
  const cx = pad + (sentinel.x + 0.5) * cell;
  const cy = pad + (sentinel.y + 0.5) * cell;
  const r = cell * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  // Danger aura, stronger while it hunts.
  const aura = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, cell * (sentinel.hunting ? 1.9 : 1.3));
  aura.addColorStop(0, sentinel.hunting ? "rgba(255,93,115,0.4)" : "rgba(255,93,115,0.18)");
  aura.addColorStop(1, "rgba(255,93,115,0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, cell * 1.9, 0, Math.PI * 2);
  ctx.fill();
  // Spiked warden body.
  ctx.shadowColor = PALETTE.rose;
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#3d1030";
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + now / 900;
    const rr = i % 2 === 0 ? r * 1.28 : r * 0.92;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  const core = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.15, 0, 0, r);
  core.addColorStop(0, "#ffd3da");
  core.addColorStop(0.5, PALETTE.rose);
  core.addColorStop(1, "#8c1d33");
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  ctx.fill();
  // One glaring eye.
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(0, -r * 0.05, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b0a18";
  ctx.beginPath();
  ctx.arc(sentinel.lookX * r * 0.14, -r * 0.05 + sentinel.lookY * r * 0.14, r * 0.17, 0, Math.PI * 2);
  ctx.fill();
  if (sentinel.hunting) {
    ctx.fillStyle = "#fff";
    ctx.font = `800 ${Math.max(11, cell * 0.4)}px "Avenir Next", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("SENTINEL!", 0, -r * 1.75);
  }
  ctx.restore();
}

function drawMine(ctx, x, y, cell, now) {
  const pulse = 0.5 + Math.sin(now / 220 + x) * 0.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = `rgba(255,93,115,${0.45 + pulse * 0.5})`;
  ctx.lineWidth = Math.max(1.8, cell * 0.05);
  ctx.beginPath(); ctx.arc(0, 0, cell * (0.3 + pulse * 0.08), 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#2b0a18";
  ctx.shadowColor = PALETTE.rose; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.arc(0, 0, cell * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = pulse > 0.5 ? "#fff" : PALETTE.rose;
  ctx.beginPath(); ctx.arc(0, 0, cell * 0.07, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPortal(ctx, x, y, cell, now) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = "#c792ff"; ctx.shadowBlur = 16;
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = ["#c792ff", "#37e0c8", "#e6ccff"][i];
    ctx.lineWidth = Math.max(1.8, cell * 0.055);
    const a = now / (700 + i * 260) * (i % 2 ? -1 : 1);
    ctx.beginPath();
    ctx.arc(0, 0, cell * (0.42 - i * 0.11), a, a + Math.PI * 1.35);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTrail(ctx, game, cell, pad) {
  ctx.save();
  game.trail.forEach((t, i) => {
    ctx.globalAlpha = 0.05 + (i / Math.max(1, game.trail.length)) * 0.3;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(pad + (t.x + 0.5) * cell, pad + (t.y + 0.5) * cell, Math.max(1.6, cell * 0.06), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

// Golden arrow at the player's shoulder pointing at the current objective:
// nearest remaining key, or the open gate. Always readable in a screenshot.
function drawObjectiveArrow(ctx, game, cell, pad, now) {
  if (game.mode !== "playing") return;
  const target = game.keysHeld >= 3
    ? game.gate
    : game.keys.filter((k) => !k.taken)
        .sort((a, b) => (Math.abs(a.x - game.player.x) + Math.abs(a.y - game.player.y)) -
                        (Math.abs(b.x - game.player.x) + Math.abs(b.y - game.player.y)))[0];
  if (!target) return;
  const px = pad + (game.player.x + 0.5) * cell;
  const py = pad + (game.player.y + 0.5) * cell;
  const angle = Math.atan2(target.y - game.player.y, target.x - game.player.x);
  const bob = Math.sin(now / 200) * cell * 0.05;
  const ax = px + Math.cos(angle) * cell * 0.85;
  const ay = py + Math.sin(angle) * cell * 0.85 + bob;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.shadowColor = PALETTE.gold; ctx.shadowBlur = 12;
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(cell * 0.22, 0);
  ctx.lineTo(-cell * 0.14, -cell * 0.15);
  ctx.lineTo(-cell * 0.14, cell * 0.15);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawPathHint(ctx, game, cell, pad) {
  if (!game.path || game.path.length === 0) return;
  ctx.save();
  ctx.fillStyle = "rgba(55,224,200,0.5)";
  for (const step of game.path.slice(0, 14)) {
    ctx.beginPath();
    ctx.arc(pad + (step.x + 0.5) * cell, pad + (step.y + 0.5) * cell, Math.max(2, cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, game, cell, pad) {
  for (const p of game.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(pad + (p.x + 0.5) * cell, pad + (p.y + 0.5) * cell, Math.max(1.4, cell * 0.05 * alpha + 1), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawBoard(ctx, game, now) {
  const size = ctx.canvas.width;
  const { maze } = game;
  const pad = Math.round(size * 0.028);
  const cell = (size - pad * 2) / Math.max(maze.cols, maze.rows);
  ctx.clearRect(0, 0, size, size);
  const bg = ctx.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size * 0.75);
  bg.addColorStop(0, THEMES[game.theme || 0].bg0);
  bg.addColorStop(1, THEMES[game.theme || 0].bg1);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  drawFloors(ctx, game, cell, pad);
  drawTrail(ctx, game, cell, pad);
  drawPathHint(ctx, game, cell, pad);
  for (const mine of game.mines || []) {
    if (!mine.spent) drawMine(ctx, pad + (mine.x + 0.5) * cell, pad + (mine.y + 0.5) * cell, cell, now);
  }
  for (const portal of game.portals || []) {
    drawPortal(ctx, pad + (portal.x + 0.5) * cell, pad + (portal.y + 0.5) * cell, cell, now);
  }
  for (const shard of game.shards) {
    if (!shard.taken) {
      drawShard(ctx, pad + (shard.x + 0.5) * cell, pad + (shard.y + 0.5) * cell, cell, now);
    }
  }
  drawGate(ctx, game, cell, pad, now);
  for (const key of game.keys) {
    if (!key.taken) {
      drawKey(ctx, pad + (key.x + 0.5) * cell, pad + (key.y + 0.5) * cell, cell, now);
    }
  }
  drawWalls(ctx, game, cell, pad);
  for (const sentinel of game.sentinels) drawSentinel(ctx, sentinel, cell, pad, now);
  drawPlayer(ctx, game, cell, pad, now);
  drawObjectiveArrow(ctx, game, cell, pad, now);
  // Danger frame while any sentinel hunts.
  if (game.sentinels.some((x) => x.hunting) && game.mode === "playing") {
    ctx.save();
    ctx.strokeStyle = `rgba(255,93,115,${0.55 + Math.sin(now / 160) * 0.3})`;
    ctx.lineWidth = 7;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    ctx.restore();
  }
  drawParticles(ctx, game, cell, pad);
  // Soft vignette so the lantern light feels real.
  const vig = ctx.createRadialGradient(size / 2, size / 2, size * 0.42, size / 2, size / 2, size * 0.78);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(4,3,18,0.14)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, size, size);
  return { cell, pad };
}

export function drawMinimap(ctx, game, now) {
  const size = ctx.canvas.width;
  const { maze, explored } = game;
  const pad = 8;
  const cell = (size - pad * 2) / Math.max(maze.cols, maze.rows);
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#0d0b24";
  roundRect(ctx, 0, 0, size, size, 10);
  ctx.fill();
  for (const c of maze.cells) {
    const seen = explored.has(c.y * maze.cols + c.x);
    const x0 = pad + c.x * cell;
    const y0 = pad + c.y * cell;
    if (!seen) {
      ctx.fillStyle = "rgba(58,51,112,0.35)";
      ctx.fillRect(x0, y0, cell, cell);
      continue;
    }
    ctx.fillStyle = THEMES[game.theme || 0].seen;
    ctx.fillRect(x0, y0, cell, cell);
    ctx.strokeStyle = THEMES[game.theme || 0].edge;
    ctx.lineWidth = Math.max(1, cell * 0.14);
    ctx.lineCap = "round";
    const edges = [
      [x0, y0, x0 + cell, y0],
      [x0 + cell, y0, x0 + cell, y0 + cell],
      [x0, y0 + cell, x0 + cell, y0 + cell],
      [x0, y0, x0, y0 + cell],
    ];
    for (let w = 0; w < 4; w++) {
      if (!c.walls[w]) continue;
      ctx.beginPath();
      ctx.moveTo(edges[w][0], edges[w][1]);
      ctx.lineTo(edges[w][2], edges[w][3]);
      ctx.stroke();
    }
  }
  const dot = (x, y, color, r, glow) => {
    ctx.save();
    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pad + (x + 0.5) * cell, pad + (y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  // Landmarks appear on the map once charted; the gate always whispers.
  for (const key of game.keys) {
    if (!key.taken && explored.has(key.y * maze.cols + key.x)) {
      dot(key.x, key.y, PALETTE.gold, Math.max(2.6, cell * 0.3), true);
    }
  }
  const gateSeen = explored.has(game.gate.y * maze.cols + game.gate.x);
  dot(game.gate.x, game.gate.y, gateSeen || game.keysHeld >= 3 ? PALETTE.teal : "rgba(55,224,200,0.4)",
    Math.max(3, cell * 0.36), true);
  for (const sentinel of game.sentinels) {
    if (explored.has(Math.round(sentinel.y) * maze.cols + Math.round(sentinel.x))) {
      dot(sentinel.x, sentinel.y, PALETTE.rose, Math.max(2.6, cell * 0.3), true);
    }
  }
  const pulse = 1 + Math.sin(now / 240) * 0.18;
  dot(game.player.x, game.player.y, "#ffe9a8", Math.max(3.2, cell * 0.36) * pulse, true);
  dot(game.player.x, game.player.y, PALETTE.gold, Math.max(2, cell * 0.22), false);
}
