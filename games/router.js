window.S21Arcade.register('router', (api) => {
  const { W, H, Sound, FX } = api;
  const COLS = 8;
  const ROWS = 5;
  const TILE = 64;
  const OX = Math.round((W - COLS * TILE) / 2);
  const OY = 68;
  const DIRS = [
    { dr: -1, dc: 0, bit: 1, opp: 4 },
    { dr: 0, dc: 1, bit: 2, opp: 8 },
    { dr: 1, dc: 0, bit: 4, opp: 1 },
    { dr: 0, dc: -1, bit: 8, opp: 2 }
  ];

  let grid = [];
  let srcRow = 2;
  let dstRow = 2;
  let curR = 2;
  let curC = 0;
  let level = 1;
  let score = 0;
  let timeLeft = 45;
  let transmitTimer = 0;
  let pulseTime = 0;

  function rotMask(mask, times = 1) {
    let m = mask & 15;
    for (let i = 0; i < (times & 3); i++) {
      m = ((m << 1) | (m >> 3)) & 15;
    }
    return m;
  }

  function computeBFS() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        grid[r][c].energized = false;
      }
    }
    const start = grid[srcRow][0];
    if (!(start.mask & 8)) return false;

    const q = [{ r: srcRow, c: 0 }];
    start.energized = true;
    while (q.length) {
      const { r, c } = q.shift();
      const cell = grid[r][c];
      for (const d of DIRS) {
        if (!(cell.mask & d.bit)) continue;
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
        const next = grid[nr][nc];
        if (!next.energized && (next.mask & d.opp)) {
          next.energized = true;
          q.push({ r: nr, c: nc });
        }
      }
    }
    const end = grid[dstRow][COLS - 1];
    return Boolean(end.energized && (end.mask & 2));
  }

  function buildLevel() {
    srcRow = Math.floor(Math.random() * ROWS);
    dstRow = Math.floor(Math.random() * ROWS);
    const req = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));

    let r = srcRow;
    let c = 0;
    req[r][c] |= 8;
    visited[r][c] = true;

    while (c < COLS - 1 || r !== dstRow) {
      const choices = [];
      if (c < COLS - 1) choices.push({ dr: 0, dc: 1, bit: 2, opp: 8, w: 3 });
      if (r > 0 && !visited[r - 1][c]) choices.push({ dr: -1, dc: 0, bit: 1, opp: 4, w: r > dstRow ? 3 : 1 });
      if (r < ROWS - 1 && !visited[r + 1][c]) choices.push({ dr: 1, dc: 0, bit: 4, opp: 1, w: r < dstRow ? 3 : 1 });

      let total = choices.reduce((s, x) => s + x.w, 0);
      let pick = Math.random() * total;
      let chosen = choices[0];
      for (const ch of choices) {
        pick -= ch.w;
        if (pick <= 0) { chosen = ch; break; }
      }
      req[r][c] |= chosen.bit;
      r += chosen.dr;
      c += chosen.dc;
      req[r][c] |= chosen.opp;
      visited[r][c] = true;
    }
    req[dstRow][COLS - 1] |= 2;

    const extras = [3, 5, 6, 7, 9, 10, 11, 12, 13, 14];
    grid = Array.from({ length: ROWS }, (_, rr) =>
      Array.from({ length: COLS }, (_, cc) => {
        let m = req[rr][cc];
        if (m === 0) {
          m = extras[Math.floor(Math.random() * extras.length)];
        } else if (m === 1 || m === 2 || m === 4 || m === 8) {
          m |= (m === 1 || m === 4) ? 5 : 10;
        }
        return { mask: m, energized: false, bonus: false, angle: 0 };
      })
    );

    let placed = 0;
    const targetBonus = Math.min(3, 1 + Math.floor(level / 2));
    for (let tries = 0; tries < 60 && placed < targetBonus; tries++) {
      const rr = Math.floor(Math.random() * ROWS);
      const cc = 1 + Math.floor(Math.random() * (COLS - 2));
      if (!grid[rr][cc].bonus && visited[rr][cc]) {
        grid[rr][cc].bonus = true;
        placed++;
      }
    }

    for (let guard = 0; guard < 12; guard++) {
      for (let rr = 0; rr < ROWS; rr++) {
        for (let cc = 0; cc < COLS; cc++) {
          if (grid[rr][cc].mask !== 15) {
            grid[rr][cc].mask = rotMask(grid[rr][cc].mask, 1 + Math.floor(Math.random() * 3));
          }
        }
      }
      if (!computeBFS()) break;
    }
    curR = srcRow;
    curC = 0;
  }

  function rotateTile(r, c) {
    if (transmitTimer > 0) return;
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
    const cell = grid[r][c];
    cell.mask = rotMask(cell.mask, 1);
    cell.angle = -Math.PI / 2;
    Sound.click();

    if (computeBFS()) {
      let bonusCount = 0;
      for (let rr = 0; rr < ROWS; rr++) {
        for (let cc = 0; cc < COLS; cc++) {
          if (grid[rr][cc].energized) {
            if (grid[rr][cc].bonus) bonusCount++;
            if ((rr + cc) % 2 === 0) {
              FX.burst(OX + cc * TILE + TILE / 2, OY + rr * TILE + TILE / 2, '#00ff9d', 8, 120);
            }
          }
        }
      }
      const gained = 140 + level * 35 + Math.round(timeLeft * 4) + bonusCount * 75;
      score += gained;
      transmitTimer = 0.72;
      Sound.levelup();
    }
  }

  function reset() {
    level = 1;
    score = 0;
    timeLeft = 45;
    transmitTimer = 0;
    pulseTime = 0;
    buildLevel();
    api.setToolbar([]);
  }

  function update(dt, a) {
    pulseTime += dt;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c].angle < 0) {
          grid[r][c].angle = Math.min(0, grid[r][c].angle + dt * 14);
        }
      }
    }

    if (transmitTimer > 0) {
      transmitTimer -= dt;
      if (transmitTimer <= 0) {
        level++;
        timeLeft = Math.min(55, timeLeft + Math.max(12, 24 - level));
        buildLevel();
      }
    } else {
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        FX.addShake(8);
        Sound.gameover();
        a.gameOver(score);
        return;
      }
    }
    a.setStats(score, `Rota #${level}`, `${Math.ceil(timeLeft)}s`);
  }

  function draw(c) {
    c.fillStyle = '#070611';
    c.fillRect(0, 0, W, H);

    // Fonte SRV-01 (esquerda) e Destino Cliente (direita)
    const srcY = OY + srcRow * TILE + TILE / 2;
    const dstY = OY + dstRow * TILE + TILE / 2;
    c.fillStyle = '#00e5ff';
    c.fillRect(OX - 46, srcY - 18, 38, 36);
    c.fillStyle = '#070611';
    c.font = 'bold 11px monospace';
    c.textAlign = 'center';
    c.fillText('SRV', OX - 27, srcY + 4);
    c.strokeStyle = '#00e5ff';
    c.lineWidth = 6;
    c.beginPath(); c.moveTo(OX - 8, srcY); c.lineTo(OX, srcY); c.stroke();

    const endDone = transmitTimer > 0;
    c.fillStyle = endDone ? '#00ff9d' : '#ff3d81';
    c.fillRect(OX + COLS * TILE + 8, dstY - 18, 38, 36);
    c.fillStyle = '#070611';
    c.fillText('OUT', OX + COLS * TILE + 27, dstY + 4);
    c.strokeStyle = endDone ? '#00ff9d' : '#ff3d81';
    c.beginPath(); c.moveTo(OX + COLS * TILE, dstY); c.lineTo(OX + COLS * TILE + 8, dstY); c.stroke();

    for (let r = 0; r < ROWS; r++) {
      for (let cIdx = 0; cIdx < COLS; cIdx++) {
        const cell = grid[r][cIdx];
        const x = OX + cIdx * TILE;
        const y = OY + r * TILE;
        const cx = x + TILE / 2;
        const cy = y + TILE / 2;

        c.fillStyle = cell.energized ? 'rgba(0, 229, 255, 0.10)' : '#0d0b1f';
        c.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
        c.strokeStyle = (r === curR && cIdx === curC) ? '#ffd166' : 'rgba(62, 56, 114, 0.55)';
        c.lineWidth = (r === curR && cIdx === curC) ? 2 : 1;
        c.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);

        c.save();
        c.translate(cx, cy);
        c.rotate(cell.angle);
        const color = endDone && cell.energized ? '#00ff9d' : (cell.energized ? '#00e5ff' : '#4a4578');
        c.strokeStyle = color;
        c.lineWidth = 7;
        c.lineCap = 'round';
        if (cell.energized) {
          c.shadowColor = color;
          c.shadowBlur = 12;
        }
        const half = TILE / 2 - 4;
        if (cell.mask & 1) { c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -half); c.stroke(); }
        if (cell.mask & 2) { c.beginPath(); c.moveTo(0, 0); c.lineTo(half, 0); c.stroke(); }
        if (cell.mask & 4) { c.beginPath(); c.moveTo(0, 0); c.lineTo(0, half); c.stroke(); }
        if (cell.mask & 8) { c.beginPath(); c.moveTo(0, 0); c.lineTo(-half, 0); c.stroke(); }

        c.fillStyle = color;
        c.beginPath();
        c.arc(0, 0, 5.5, 0, Math.PI * 2);
        c.fill();

        if (cell.bonus) {
          const s = 1 + Math.sin(pulseTime * 6) * 0.15;
          c.fillStyle = cell.energized ? '#00ff9d' : '#ffd166';
          c.fillRect(-5 * s, -5 * s, 10 * s, 10 * s);
        }
        c.restore();
      }
    }
  }

  return {
    kicker: 'PACKET ROUTER • BFS',
    title: 'Packet Router',
    desc: 'Gire os nós de rede para conectar SRV-01 até OUT e energizar os pacotes dourados.',
    hint: 'Clique/Toque nas peças para girar • Teclado: Setas/WASD + Espaço',
    touchLayout: 'canvas',
    reset, update, draw,
    onPointerDown(x, y) {
      const c = Math.floor((x - OX) / TILE);
      const r = Math.floor((y - OY) / TILE);
      if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
        curR = r; curC = c;
        rotateTile(r, c);
      }
    },
    onKeyDown(e) {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') curR = (curR + ROWS - 1) % ROWS;
      else if (k === 'arrowdown' || k === 's') curR = (curR + 1) % ROWS;
      else if (k === 'arrowleft' || k === 'a') curC = (curC + COLS - 1) % COLS;
      else if (k === 'arrowright' || k === 'd') curC = (curC + 1) % COLS;
      else if (k === ' ' || k === 'enter') { e.preventDefault(); rotateTile(curR, curC); }
    }
  };
});
