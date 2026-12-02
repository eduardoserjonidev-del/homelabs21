window.S21Arcade.register('tetris', (api) => {
  const { W, H, Keys, Sound, FX } = api;
  const COLS = 10, ROWS = 20, CELL = 20;
  const BX = 260, BY = 25;

  const SHAPES = {
    I: { color: '#00e5ff', mat: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
    O: { color: '#ffd166', mat: [[1,1],[1,1]] },
    T: { color: '#a855f7', mat: [[0,1,0],[1,1,1],[0,0,0]] },
    S: { color: '#39ff9c', mat: [[0,1,1],[1,1,0],[0,0,0]] },
    Z: { color: '#ff3d81', mat: [[1,1,0],[0,1,1],[0,0,0]] },
    J: { color: '#38bdf8', mat: [[1,0,0],[1,1,1],[0,0,0]] },
    L: { color: '#fb923c', mat: [[0,0,1],[1,1,1],[0,0,0]] }
  };
  const KEYS = Object.keys(SHAPES);

  let board, bag, queue, cur, holdKey, canHold;
  let score, lines, level, combo, dropAcc, lockAcc, moveHoldDir, moveHoldAcc;

  function cloneMat(m) { return m.map((r) => [...r]); }
  function rotateMat(m) {
    const N = m.length;
    const out = Array.from({ length: N }, () => Array(N).fill(0));
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) out[c][N - 1 - r] = m[r][c];
    return out;
  }

  function refillBag() {
    const fresh = [...KEYS].sort(() => Math.random() - 0.5);
    bag.push(...fresh);
  }

  function nextFromBag() {
    if (bag.length < 7) refillBag();
    return bag.shift();
  }

  function collides(mat, px, py) {
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        const nx = px + c, ny = py + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  }

  function spawnPiece(key) {
    const k = key || queue.shift();
    if (!key) queue.push(nextFromBag());
    const def = SHAPES[k];
    const mat = cloneMat(def.mat);
    cur = { key: k, color: def.color, mat, x: Math.floor((COLS - mat[0].length) / 2), y: -1 };
    lockAcc = 0;
    if (collides(cur.mat, cur.x, cur.y + 1) && collides(cur.mat, cur.x, cur.y)) {
      Sound.gameover();
      api.gameOver(score, `Stack Overflow no Nível ${level} • ${lines} linhas limpas.`);
      return false;
    }
    return true;
  }

  function tryMove(dx, dy) {
    if (!cur) return false;
    if (!collides(cur.mat, cur.x + dx, cur.y + dy)) {
      cur.x += dx; cur.y += dy;
      if (dx !== 0) lockAcc = 0;
      return true;
    }
    return false;
  }

  function tryRotate() {
    if (!cur || cur.key === 'O') return;
    const rot = rotateMat(cur.mat);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!collides(rot, cur.x + kick, cur.y)) {
        cur.mat = rot; cur.x += kick; lockAcc = 0;
        Sound.click();
        return;
      }
    }
  }

  function doHold() {
    if (!cur || !canHold) return;
    canHold = false;
    const prev = holdKey;
    holdKey = cur.key;
    Sound.click();
    spawnPiece(prev || null);
  }

  function ghostY() {
    let gy = cur.y;
    while (!collides(cur.mat, cur.x, gy + 1)) gy++;
    return gy;
  }

  function lockPiece() {
    for (let r = 0; r < cur.mat.length; r++) {
      for (let c = 0; c < cur.mat[r].length; c++) {
        if (!cur.mat[r][c]) continue;
        const ny = cur.y + r, nx = cur.x + c;
        if (ny < 0) {
          Sound.gameover();
          api.gameOver(score, `Stack Overflow no Nível ${level} • ${lines} linhas limpas.`);
          return;
        }
        board[ny][nx] = cur.color;
      }
    }

    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every(Boolean)) {
        board.splice(r, 1);
        board.unshift(Array(COLS).fill(null));
        FX.burst(BX + (COLS * CELL) / 2, BY + r * CELL + CELL / 2, '#00e5ff', 14, 170);
        cleared++;
        r++;
      }
    }

    if (cleared > 0) {
      combo++;
      lines += cleared;
      level = 1 + Math.floor(lines / 10);
      const pts = [0, 100, 300, 500, 800][cleared] * level + (combo > 1 ? combo * 50 : 0);
      score += pts;
      if (cleared === 4) {
        FX.addShake(6);
        Sound.levelup();
        api.showToast(`QUAD CLEAR! +${pts} pts`);
      } else {
        Sound.bonus();
      }
    } else {
      combo = 0;
      Sound.place();
    }

    canHold = true;
    spawnPiece();
  }

  function hardDrop() {
    if (!cur) return;
    const gy = ghostY();
    score += Math.max(0, gy - cur.y) * 2;
    cur.y = gy;
    FX.addShake(2.2);
    lockPiece();
  }

  function syncToolbar() {
    api.setToolbar([
      { label: '↺ Girar (↑)', onClick: () => tryRotate() },
      { label: '⬇ Hard Drop (Espaço)', active: true, onClick: () => hardDrop() },
      { label: '⇄ Hold (C)', variant: 'magenta', onClick: () => doHold() }
    ]);
  }

  function reset() {
    board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    bag = []; queue = [];
    for (let i = 0; i < 4; i++) queue.push(nextFromBag());
    holdKey = null; canHold = true;
    score = 0; lines = 0; level = 1; combo = 0;
    dropAcc = 0; lockAcc = 0; moveHoldDir = 0; moveHoldAcc = 0;
    spawnPiece();
    syncToolbar();
  }

  function update(dt, a) {
    if (!cur) return;

    // Movimento contínuo suave ao segurar ← / →
    const dir = (Keys.ArrowRight || Keys.d ? 1 : 0) - (Keys.ArrowLeft || Keys.a ? 1 : 0);
    if (dir !== 0 && dir === moveHoldDir) {
      moveHoldAcc += dt;
      if (moveHoldAcc >= 0.16) {
        tryMove(dir, 0);
        moveHoldAcc = 0.11;
      }
    } else {
      moveHoldDir = dir;
      moveHoldAcc = 0;
    }

    const soft = Keys.ArrowDown || Keys.s;
    const baseInt = Math.max(0.08, 0.72 - (level - 1) * 0.065);
    const interval = soft ? Math.min(baseInt, 0.045) : baseInt;

    dropAcc += dt;
    if (dropAcc >= interval) {
      dropAcc = 0;
      if (tryMove(0, 1)) {
        if (soft) score += 1;
        lockAcc = 0;
      }
    }

    // Lock delay suave quando encosta no fundo
    if (collides(cur.mat, cur.x, cur.y + 1)) {
      lockAcc += dt;
      if (lockAcc >= 0.42) lockPiece();
    }

    a.setStats(score, 'Nível / Linhas', `Nv.${level} • ${lines}L`);
  }

  function drawMiniPiece(c, key, cx, cy, size = 14) {
    if (!key) return;
    const def = SHAPES[key];
    const m = def.mat;
    const ox = cx - (m[0].length * size) / 2;
    const oy = cy - (m.length * size) / 2;
    c.fillStyle = def.color;
    for (let r = 0; r < m.length; r++) {
      for (let col = 0; col < m[r].length; col++) {
        if (m[r][col]) c.fillRect(ox + col * size + 1, oy + r * size + 1, size - 2, size - 2);
      }
    }
  }

  function draw(c) {
    c.fillStyle = '#070611'; c.fillRect(0, 0, W, H);

    // Moldura da matriz principal
    c.fillStyle = '#0c0a1d';
    c.fillRect(BX, BY, COLS * CELL, ROWS * CELL);
    c.strokeStyle = '#433c80'; c.lineWidth = 2;
    c.strokeRect(BX - 1, BY - 1, COLS * CELL + 2, ROWS * CELL + 2);

    c.strokeStyle = 'rgba(40, 36, 77, 0.35)'; c.lineWidth = 1;
    for (let x = 1; x < COLS; x++) {
      c.beginPath(); c.moveTo(BX + x * CELL, BY); c.lineTo(BX + x * CELL, BY + ROWS * CELL); c.stroke();
    }
    for (let y = 1; y < ROWS; y++) {
      c.beginPath(); c.moveTo(BX, BY + y * CELL); c.lineTo(BX + COLS * CELL, BY + y * CELL); c.stroke();
    }

    // Blocos fixados
    for (let r = 0; r < ROWS; r++) {
      for (let col = 0; col < COLS; col++) {
        if (!board[r][col]) continue;
        c.fillStyle = board[r][col];
        c.fillRect(BX + col * CELL + 1.5, BY + r * CELL + 1.5, CELL - 3, CELL - 3);
      }
    }

    if (cur) {
      // Peça fantasma (Ghost Piece)
      const gy = ghostY();
      c.strokeStyle = cur.color; c.lineWidth = 1.5; c.globalAlpha = 0.35;
      for (let r = 0; r < cur.mat.length; r++) {
        for (let col = 0; col < cur.mat[r].length; col++) {
          if (cur.mat[r][col] && gy + r >= 0) {
            c.strokeRect(BX + (cur.x + col) * CELL + 2, BY + (gy + r) * CELL + 2, CELL - 4, CELL - 4);
          }
        }
      }
      c.globalAlpha = 1;

      // Peça ativa
      c.fillStyle = cur.color;
      for (let r = 0; r < cur.mat.length; r++) {
        for (let col = 0; col < cur.mat[r].length; col++) {
          if (cur.mat[r][col] && cur.y + r >= 0) {
            c.fillRect(BX + (cur.x + col) * CELL + 1.5, BY + (cur.y + r) * CELL + 1.5, CELL - 3, CELL - 3);
          }
        }
      }
    }

    // Painel esquerdo: HOLD
    c.fillStyle = '#141229'; c.strokeStyle = '#28244d'; c.lineWidth = 1.5;
    c.fillRect(105, 40, 125, 110); c.strokeRect(105, 40, 125, 110);
    c.fillStyle = '#00e5ff'; c.font = '600 12px JetBrains Mono, monospace'; c.textAlign = 'center';
    c.fillText('HOLD [C]', 167, 62);
    drawMiniPiece(c, holdKey, 167, 108, 15);

    // Painel direito: NEXT (3 próximas)
    c.fillStyle = '#141229'; c.strokeStyle = '#28244d';
    c.fillRect(490, 40, 125, 250); c.strokeRect(490, 40, 125, 250);
    c.fillStyle = '#ff3d81';
    c.fillText('PRÓXIMAS', 552, 62);
    queue.slice(0, 3).forEach((k, idx) => drawMiniPiece(c, k, 552, 106 + idx * 66, 13));
  }

  return {
    kicker: 'STACK OVERFLOW • TETRIS NEON',
    title: 'Stack Overflow',
    desc: 'Empilhe blocos de memória, use a peça reserva (Hold) e limpe 4 linhas de uma vez para bônus máximo.',
    hint: 'Teclado: ← → movem • ↑ gira • ↓ acelera • Espaço Hard Drop • C reserva (Hold)',
    touchLayout: 'dpad',
    reset, update, draw,
    onKeyDown(e) {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') { tryMove(-1, 0); moveHoldDir = -1; moveHoldAcc = 0; }
      else if (k === 'arrowright' || k === 'd') { tryMove(1, 0); moveHoldDir = 1; moveHoldAcc = 0; }
      else if (k === 'arrowup' || k === 'w') tryRotate();
      else if (e.code === 'Space') hardDrop();
      else if (k === 'c' || e.key === 'Shift') doHold();
    },
    onTouchAction(act) {
      if (act === 'left') tryMove(-1, 0);
      else if (act === 'right') tryMove(1, 0);
      else if (act === 'up') tryRotate();
      else if (act === 'down') { if (tryMove(0, 1)) score += 1; }
    },
    onPointerUp(_x, _y, dx, dy) {
      const dist = Math.hypot(dx, dy);
      if (dist < 14) tryRotate();
      else if (Math.abs(dx) > Math.abs(dy)) tryMove(dx > 0 ? 1 : -1, 0);
      else if (dy > 45) hardDrop();
    }
  };
});
