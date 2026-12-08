window.S21Arcade.register('g2048', (api) => {
  const { W, H, Sound, FX } = api;
  const N = 4;
  const CELL = 82;
  const GAP = 10;
  const BOARD_PX = N * CELL + (N + 1) * GAP;
  const BX = 108;
  const BY = Math.round((H - BOARD_PX) / 2);

  const COLORS = {
    2: ['#16213e', '#00e5ff'],
    4: ['#1b2a4a', '#4df0ff'],
    8: ['#241e4e', '#b56bff'],
    16: ['#361d5c', '#ff6bd6'],
    32: ['#4a1942', '#ff3d81'],
    64: ['#5c1a2e', '#ff7b54'],
    128: ['#3d2e14', '#ffd166'],
    256: ['#4f3b14', '#ffe082'],
    512: ['#123d33', '#00ff9d'],
    1024: ['#0e4f44', '#64ffda'],
    2048: ['#00e5ff', '#070611']
  };

  let board = [];
  let tiles = [];
  let nextId = 1;
  let score = 0;
  let moves = 0;
  let maxTile = 2;
  let undoSnap = null;
  let undoLeft = 1;
  let overTimer = 0;

  function syncToolbar() {
    api.setToolbar([
      {
        label: `↶ Desfazer (${undoLeft})`,
        disabled: !undoSnap || undoLeft <= 0 || overTimer > 0,
        onClick() {
          if (!undoSnap || undoLeft <= 0) return;
          undoLeft--;
          board = undoSnap.board.map((row) => [...row]);
          score = undoSnap.score;
          undoSnap = null;
          rebuildTiles();
          syncToolbar();
        }
      }
    ]);
  }

  function rebuildTiles() {
    tiles = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (board[r][c] > 0) {
          tiles.push({ id: nextId++, val: board[r][c], r, c, fr: r, fc: c, t: 1, pop: 0 });
        }
      }
    }
  }

  function spawnTile() {
    const empty = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (board[r][c] === 0) empty.push({ r, c });
      }
    }
    if (!empty.length) return false;
    const spot = empty[Math.floor(Math.random() * empty.length)];
    const val = Math.random() < 0.9 ? 2 : 4;
    board[spot.r][spot.c] = val;
    tiles.push({ id: nextId++, val, r: spot.r, c: spot.c, fr: spot.r, fc: spot.c, t: 1, pop: 1 });
    return true;
  }

  function canMove() {
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const v = board[r][c];
        if (v === 0) return true;
        if (r + 1 < N && board[r + 1][c] === v) return true;
        if (c + 1 < N && board[r][c + 1] === v) return true;
      }
    }
    return false;
  }

  function slide(dir) {
    if (overTimer > 0) return;
    const prevBoard = board.map((r) => [...r]);
    const prevScore = score;
    const nextBoard = Array.from({ length: N }, () => Array(N).fill(0));
    const nextTiles = [];
    let moved = false;
    let mergedAny = false;

    for (let i = 0; i < N; i++) {
      const line = [];
      for (let j = 0; j < N; j++) {
        const r = dir === 0 ? j : dir === 2 ? N - 1 - j : i;
        const c = dir === 3 ? j : dir === 1 ? N - 1 - j : i;
        if (board[r][c] > 0) line.push({ val: board[r][c], r, c });
      }

      let outIdx = 0;
      for (let k = 0; k < line.length; k++) {
        const cur = line[k];
        const tr = dir === 0 ? outIdx : dir === 2 ? N - 1 - outIdx : i;
        const tc = dir === 3 ? outIdx : dir === 1 ? N - 1 - outIdx : i;

        if (k + 1 < line.length && line[k + 1].val === cur.val) {
          const nxt = line[k + 1];
          const mergedVal = cur.val * 2;
          nextBoard[tr][tc] = mergedVal;
          score += mergedVal;
          if (mergedVal > maxTile) {
            maxTile = mergedVal;
            if (maxTile === 512 || maxTile === 2048) undoLeft++;
          }
          nextTiles.push({ id: nextId++, val: mergedVal, r: tr, c: tc, fr: cur.r, fc: cur.c, t: 0, pop: 1 });
          FX.burst(BX + GAP + tc * (CELL + GAP) + CELL / 2, BY + GAP + tr * (CELL + GAP) + CELL / 2, '#00e5ff', 10, 140);
          moved = true;
          mergedAny = true;
          k++;
        } else {
          nextBoard[tr][tc] = cur.val;
          if (tr !== cur.r || tc !== cur.c) moved = true;
          nextTiles.push({ id: nextId++, val: cur.val, r: tr, c: tc, fr: cur.r, fc: cur.c, t: 0, pop: 0 });
        }
        outIdx++;
      }
    }

    if (!moved) return;
    undoSnap = { board: prevBoard, score: prevScore };
    board = nextBoard;
    tiles = nextTiles;
    moves++;
    spawnTile();
    if (mergedAny) Sound.eat();
    else Sound.click();
    syncToolbar();

    if (!canMove()) {
      overTimer = 0.65;
    }
  }

  function reset() {
    board = Array.from({ length: N }, () => Array(N).fill(0));
    tiles = [];
    score = 0;
    moves = 0;
    maxTile = 2;
    undoSnap = null;
    undoLeft = 1;
    overTimer = 0;
    spawnTile();
    spawnTile();
    syncToolbar();
  }

  function update(dt, a) {
    for (const tl of tiles) {
      if (tl.t < 1) tl.t = Math.min(1, tl.t + dt * 11);
      if (tl.pop > 0) tl.pop = Math.max(0, tl.pop - dt * 5);
    }
    if (overTimer > 0) {
      overTimer -= dt;
      if (overTimer <= 0) {
        Sound.gameover();
        a.gameOver(score);
        return;
      }
    }
    a.setStats(score, 'Bloco Máx', `${maxTile}B`);
  }

  function draw(c) {
    c.fillStyle = '#070611';
    c.fillRect(0, 0, W, H);

    // Tabuleiro
    c.fillStyle = '#0d0b1f';
    c.fillRect(BX, BY, BOARD_PX, BOARD_PX);
    c.strokeStyle = '#332d63';
    c.lineWidth = 2;
    c.strokeRect(BX, BY, BOARD_PX, BOARD_PX);

    for (let r = 0; r < N; r++) {
      for (let col = 0; col < N; col++) {
        c.fillStyle = '#14112b';
        c.fillRect(BX + GAP + col * (CELL + GAP), BY + GAP + r * (CELL + GAP), CELL, CELL);
      }
    }

    for (const tl of tiles) {
      const ease = 1 - Math.pow(1 - tl.t, 3);
      const ir = tl.fr + (tl.r - tl.fr) * ease;
      const ic = tl.fc + (tl.c - tl.fc) * ease;
      const x = BX + GAP + ic * (CELL + GAP);
      const y = BY + GAP + ir * (CELL + GAP);
      const scale = 1 + Math.sin(tl.pop * Math.PI) * 0.14;
      const [bg, fg] = COLORS[tl.val] || ['#ffd166', '#070611'];

      c.save();
      c.translate(x + CELL / 2, y + CELL / 2);
      c.scale(scale, scale);
      c.fillStyle = bg;
      c.fillRect(-CELL / 2, -CELL / 2, CELL, CELL);
      c.strokeStyle = fg;
      c.lineWidth = 1.8;
      c.strokeRect(-CELL / 2, -CELL / 2, CELL, CELL);

      c.fillStyle = fg;
      c.font = `bold ${tl.val >= 1024 ? 22 : tl.val >= 128 ? 26 : 30}px Space Grotesk, sans-serif`;
      c.textAlign = 'center';
      c.fillText(String(tl.val), 0, 9);
      c.restore();
    }

    // Painel lateral de telemetria
    const px = BX + BOARD_PX + 24;
    c.fillStyle = '#0d0b1f';
    c.fillRect(px, BY, 198, BOARD_PX);
    c.strokeStyle = '#2b2654';
    c.strokeRect(px, BY, 198, BOARD_PX);

    c.fillStyle = '#00e5ff';
    c.font = 'bold 13px monospace';
    c.textAlign = 'left';
    c.fillText('MEMÓRIA OVERCLOCK', px + 16, BY + 34);
    c.fillStyle = '#a8a3d1';
    c.font = '12px sans-serif';
    c.fillText(`Jogadas: ${moves}`, px + 16, BY + 68);
    c.fillText(`Meta: 2048B`, px + 16, BY + 92);
    c.fillText('Combine blocos iguais', px + 16, BY + 134);
    c.fillText('em potências de 2.', px + 16, BY + 152);
    c.fillStyle = '#ffd166';
    c.fillText('+1 Desfazer em 512B', px + 16, BY + 192);
  }

  return {
    kicker: '2048 OVERCLOCK • BINÁRIO',
    title: '2048 Overclock',
    desc: 'Funda blocos de memória em potências de 2 até alcançar 2048B ou mais.',
    hint: 'Teclado: Setas ou WASD • Celular: deslize na tela ou use o D-pad',
    touchLayout: 'dpad',
    reset, update, draw,
    onKeyDown(e) {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') { e.preventDefault(); slide(0); }
      else if (k === 'arrowright' || k === 'd') { e.preventDefault(); slide(1); }
      else if (k === 'arrowdown' || k === 's') { e.preventDefault(); slide(2); }
      else if (k === 'arrowleft' || k === 'a') { e.preventDefault(); slide(3); }
    },
    onTouchAction(act) {
      if (act === 'up') slide(0);
      else if (act === 'right') slide(1);
      else if (act === 'down') slide(2);
      else if (act === 'left') slide(3);
    },
    onPointerUp(_x, _y, dx, dy) {
      if (Math.hypot(dx, dy) > 24) {
        if (Math.abs(dx) > Math.abs(dy)) slide(dx > 0 ? 1 : 3);
        else slide(dy > 0 ? 2 : 0);
      }
    }
  };
});
