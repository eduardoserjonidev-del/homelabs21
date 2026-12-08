window.S21Arcade.register('sweeper', (api) => {
  const { W, H, Sound, FX } = api;
  const COLS = 16;
  const ROWS = 10;
  const CELL = 34;
  const OX = Math.round((W - COLS * CELL) / 2);
  const OY = 64;
  const NUM_COLORS = ['', '#00e5ff', '#00ff9d', '#ff3d81', '#b56bff', '#ffd166', '#64ffda', '#ffffff', '#ff7b54'];

  let grid = [];
  let sector = 1;
  let bugTotal = 22;
  let flagsUsed = 0;
  let revealedSafe = 0;
  let firstClick = true;
  let flagMode = false;
  let hints = 1;
  let score = 0;
  let curR = 4;
  let curC = 7;

  const canvasEl = document.getElementById('arcade-canvas');
  function preventCtx(e) { e.preventDefault(); }
  canvasEl?.addEventListener('contextmenu', preventCtx);

  function syncToolbar() {
    api.setToolbar([
      {
        label: flagMode ? '🚩 Modo: Bandeira' : '🔍 Modo: Abrir',
        active: flagMode,
        onClick() {
          flagMode = !flagMode;
          syncToolbar();
        }
      },
      {
        label: `💡 Scan (${hints})`,
        disabled: hints <= 0 || firstClick,
        onClick() {
          if (hints <= 0 || firstClick) return;
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              if (!grid[r][c].bug && !grid[r][c].rev) {
                hints--;
                reveal(r, c);
                syncToolbar();
                return;
              }
            }
          }
        }
      }
    ]);
  }

  function buildEmpty() {
    bugTotal = Math.min(42, 18 + sector * 4);
    flagsUsed = 0;
    revealedSafe = 0;
    firstClick = true;
    grid = Array.from({ length: ROWS }, () =>
      Array.from({ length: COLS }, () => ({ bug: false, adj: 0, rev: false, flag: false }))
    );
  }

  function placeBugs(safeR, safeC) {
    let placed = 0;
    while (placed < bugTotal) {
      const r = Math.floor(Math.random() * ROWS);
      const c = Math.floor(Math.random() * COLS);
      if (grid[r][c].bug) continue;
      if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
      grid[r][c].bug = true;
      placed++;
    }
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        let count = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && grid[nr][nc].bug) count++;
          }
        }
        grid[r][c].adj = count;
      }
    }
  }

  function toggleFlag(r, c) {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
    const cell = grid[r][c];
    if (cell.rev) return;
    cell.flag = !cell.flag;
    flagsUsed += cell.flag ? 1 : -1;
    Sound.click();
  }

  function reveal(r, c) {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
    if (firstClick) {
      placeBugs(r, c);
      firstClick = false;
      syncToolbar();
    }
    const cell = grid[r][c];
    if (cell.flag) return;

    // Chording se clicar em número já revelado com bandeiras suficientes ao redor
    if (cell.rev && cell.adj > 0) {
      let adjFlags = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && grid[nr][nc].flag) adjFlags++;
        }
      }
      if (adjFlags === cell.adj) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && !grid[nr][nc].rev && !grid[nr][nc].flag) {
              reveal(nr, nc);
            }
          }
        }
      }
      return;
    }

    if (cell.rev) return;

    if (cell.bug) {
      for (let rr = 0; rr < ROWS; rr++) {
        for (let cc = 0; cc < COLS; cc++) {
          if (grid[rr][cc].bug) grid[rr][cc].rev = true;
        }
      }
      FX.burst(OX + c * CELL + CELL / 2, OY + r * CELL + CELL / 2, '#ff3d81', 30, 240);
      FX.addShake(11);
      Sound.explode();
      api.gameOver(score);
      return;
    }

    // Flood fill para áreas vazias
    const q = [{ r, c }];
    cell.rev = true;
    let opened = 0;
    while (q.length) {
      const cur = q.shift();
      opened++;
      revealedSafe++;
      score += 5 + sector;
      const cc = grid[cur.r][cur.c];
      if (cc.adj === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = cur.r + dr, nc = cur.c + dc;
            if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
              const nb = grid[nr][nc];
              if (!nb.rev && !nb.flag && !nb.bug) {
                nb.rev = true;
                q.push({ r: nr, c: nc });
              }
            }
          }
        }
      }
    }

    if (opened > 4) {
      FX.burst(OX + c * CELL + CELL / 2, OY + r * CELL + CELL / 2, '#00e5ff', 14, 150);
    }
    Sound.place();

    const totalSafe = ROWS * COLS - bugTotal;
    if (revealedSafe >= totalSafe) {
      score += 250 + sector * 50;
      hints = Math.min(2, hints + 1);
      FX.burst(W / 2, H / 2, '#00ff9d', 32, 250);
      Sound.levelup();
      sector++;
      buildEmpty();
      syncToolbar();
    }
  }

  function reset() {
    sector = 1;
    score = 0;
    hints = 1;
    flagMode = false;
    curR = 4;
    curC = 7;
    buildEmpty();
    syncToolbar();
  }

  function update(_dt, a) {
    a.setStats(score, `Setor ${sector}`, `Bugs: ${Math.max(0, bugTotal - flagsUsed)}`);
  }

  function draw(c) {
    c.fillStyle = '#070611';
    c.fillRect(0, 0, W, H);

    for (let r = 0; r < ROWS; r++) {
      for (let col = 0; col < COLS; col++) {
        const cell = grid[r][col];
        const x = OX + col * CELL;
        const y = OY + r * CELL;

        if (!cell.rev) {
          c.fillStyle = '#151230';
          c.fillRect(x + 1.5, y + 1.5, CELL - 3, CELL - 3);
          c.strokeStyle = (r === curR && col === curC) ? '#ffd166' : '#2f295e';
          c.lineWidth = (r === curR && col === curC) ? 2 : 1;
          c.strokeRect(x + 1.5, y + 1.5, CELL - 3, CELL - 3);

          if (cell.flag) {
            c.fillStyle = '#ff3d81';
            c.beginPath();
            c.moveTo(x + 11, y + 8);
            c.lineTo(x + 25, y + 13);
            c.lineTo(x + 11, y + 19);
            c.closePath();
            c.fill();
            c.fillRect(x + 10, y + 8, 2.5, 18);
          }
        } else {
          c.fillStyle = cell.bug ? '#3b1026' : '#0b091c';
          c.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
          c.strokeStyle = 'rgba(46, 41, 90, 0.45)';
          c.lineWidth = 1;
          c.strokeRect(x + 1, y + 1, CELL - 2, CELL - 2);

          if (cell.bug) {
            c.fillStyle = '#ff3d81';
            c.beginPath();
            c.arc(x + CELL / 2, y + CELL / 2, 8, 0, Math.PI * 2);
            c.fill();
          } else if (cell.adj > 0) {
            c.fillStyle = NUM_COLORS[cell.adj] || '#ffffff';
            c.font = 'bold 17px monospace';
            c.textAlign = 'center';
            c.fillText(String(cell.adj), x + CELL / 2, y + CELL / 2 + 6);
          }
        }
      }
    }
  }

  return {
    kicker: 'BUG SWEEPER • FLOOD FILL',
    title: 'Bug Sweeper',
    desc: 'Isole todos os bugs ocultos sem detonar nenhum setor corrompido.',
    hint: 'Clique/Toque abre (ou alterna Bandeira na barra acima) • Botão direito/F marca bandeira',
    touchLayout: 'canvas',
    reset, update, draw,
    onPointerDown(x, y, e) {
      const col = Math.floor((x - OX) / CELL);
      const r = Math.floor((y - OY) / CELL);
      if (r < 0 || r >= ROWS || col < 0 || col >= COLS) return;
      curR = r; curC = col;
      if (e && e.button === 2) toggleFlag(r, col);
      else if (flagMode) toggleFlag(r, col);
      else reveal(r, col);
    },
    onKeyDown(e) {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') curR = (curR + ROWS - 1) % ROWS;
      else if (k === 'arrowdown' || k === 's') curR = (curR + 1) % ROWS;
      else if (k === 'arrowleft' || k === 'a') curC = (curC + COLS - 1) % COLS;
      else if (k === 'arrowright' || k === 'd') curC = (curC + 1) % COLS;
      else if (k === 'f' || k === ' ') { e.preventDefault(); toggleFlag(curR, curC); }
      else if (k === 'enter') { e.preventDefault(); reveal(curR, curC); }
    },
    destroy() {
      canvasEl?.removeEventListener('contextmenu', preventCtx);
    }
  };
});
