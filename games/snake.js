window.S21Arcade.register('snake', (api) => {
  const { W, H, Sound, FX } = api;
  const CELL = 30;
  const COLS = Math.floor(W / CELL);
  const ROWS = Math.floor(H / CELL);

  let snake = [], dir = { x: 1, y: 0 }, queue = [];
  let food = { x: 14, y: 7 }, bonus = null;
  let eaten = 0, score = 0, stepAcc = 0, stepTime = 0.135, time = 0;

  function randomFree() {
    for (let i = 0; i < 200; i++) {
      const x = Math.floor(Math.random() * COLS);
      const y = Math.floor(Math.random() * ROWS);
      if (snake.some((s) => s.x === x && s.y === y)) continue;
      if (food && food.x === x && food.y === y) continue;
      if (bonus && bonus.x === x && bonus.y === y) continue;
      return { x, y };
    }
    return { x: 0, y: 0 };
  }

  function queueDir(nx, ny) {
    const last = queue.length ? queue[queue.length - 1] : dir;
    if (last.x + nx === 0 && last.y + ny === 0) return;
    if (last.x === nx && last.y === ny) return;
    if (queue.length < 2) queue.push({ x: nx, y: ny });
  }

  function reset() {
    snake = [{ x: 6, y: 7 }, { x: 5, y: 7 }, { x: 4, y: 7 }];
    dir = { x: 1, y: 0 };
    queue = [];
    eaten = 0; score = 0; stepAcc = 0; stepTime = 0.135; bonus = null;
    food = randomFree();
    api.setToolbar([]);
  }

  function update(dt, a) {
    time += dt;
    if (bonus) {
      bonus.ttl -= dt;
      if (bonus.ttl <= 0) bonus = null;
    }

    stepAcc += dt;
    while (stepAcc >= stepTime) {
      stepAcc -= stepTime;
      if (queue.length) dir = queue.shift();

      const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
      if (
        head.x < 0 || head.x >= COLS ||
        head.y < 0 || head.y >= ROWS ||
        snake.some((s) => s.x === head.x && s.y === head.y)
      ) {
        FX.burst(snake[0].x * CELL + CELL / 2, snake[0].y * CELL + CELL / 2, '#ff3d81', 26, 220);
        FX.addShake(9);
        Sound.gameover();
        a.gameOver(score);
        return;
      }

      snake.unshift(head);
      if (head.x === food.x && head.y === food.y) {
        score += 10; eaten++;
        stepTime = Math.max(0.062, 0.135 - eaten * 0.0022);
        FX.burst(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, '#00e5ff', 14, 150);
        Sound.eat();
        food = randomFree();
        if (eaten % 5 === 0 && !bonus) {
          const c = randomFree();
          bonus = { x: c.x, y: c.y, ttl: 6.5, max: 6.5 };
        }
      } else if (bonus && head.x === bonus.x && head.y === bonus.y) {
        score += 50;
        FX.burst(bonus.x * CELL + CELL / 2, bonus.y * CELL + CELL / 2, '#ffd166', 22, 190);
        FX.addShake(4);
        Sound.bonus();
        bonus = null;
      } else {
        snake.pop();
      }
    }

    a.setStats(score, 'Velocidade', `${(0.135 / stepTime).toFixed(1)}x`);
  }

  function draw(c) {
    c.fillStyle = '#070611';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(40, 36, 77, 0.35)';
    c.lineWidth = 1;
    for (let x = 0; x <= W; x += CELL) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y <= H; y += CELL) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }

    const pulse = 0.85 + Math.sin(time * 7) * 0.15;
    c.save();
    c.shadowColor = '#00e5ff'; c.shadowBlur = 16; c.fillStyle = '#00e5ff';
    c.beginPath();
    c.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.32 * pulse, 0, Math.PI * 2);
    c.fill();
    c.restore();

    if (bonus) {
      const bx = bonus.x * CELL + CELL / 2, by = bonus.y * CELL + CELL / 2;
      c.save();
      c.shadowColor = '#ffd166'; c.shadowBlur = 16; c.fillStyle = '#ffd166';
      c.fillRect(bx - 7, by - 7, 14, 14);
      c.strokeStyle = '#ff3d81'; c.lineWidth = 2.5;
      c.beginPath();
      c.arc(bx, by, 13, -Math.PI / 2, -Math.PI / 2 + (bonus.ttl / bonus.max) * Math.PI * 2);
      c.stroke();
      c.restore();
    }

    for (let i = snake.length - 1; i >= 0; i--) {
      const seg = snake[i];
      const ratio = i / Math.max(1, snake.length - 1);
      const pad = i === 0 ? 2 : 3.5;
      c.fillStyle = `rgb(${Math.round(ratio * 255)},${Math.round(229 - ratio * 168)},${Math.round(255 - ratio * 126)})`;
      c.fillRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2);
      if (i === 0) {
        c.fillStyle = '#090814';
        const cx = seg.x * CELL + CELL / 2 + dir.x * 5;
        const cy = seg.y * CELL + CELL / 2 + dir.y * 5;
        const ex = dir.y !== 0 ? 5 : 0, ey = dir.x !== 0 ? 5 : 0;
        c.fillRect(cx - ex - 2, cy - ey - 2, 4, 4);
        c.fillRect(cx + ex - 2, cy + ey - 2, 4, 4);
      }
    }
  }

  return {
    kicker: 'CYBER SNAKE • OVERCLOCK',
    title: 'Cyber Snake',
    desc: 'Colete pacotes ciano (+10) e núcleos Overclock (+50) antes que expirem.',
    hint: 'Teclado: Setas ou WASD • P pausa • Celular: deslize na tela ou use o D-pad',
    touchLayout: 'dpad',
    reset, update, draw,
    onKeyDown(e) {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') queueDir(0, -1);
      else if (k === 'arrowdown' || k === 's') queueDir(0, 1);
      else if (k === 'arrowleft' || k === 'a') queueDir(-1, 0);
      else if (k === 'arrowright' || k === 'd') queueDir(1, 0);
    },
    onTouchAction(act) {
      if (act === 'up') queueDir(0, -1);
      else if (act === 'down') queueDir(0, 1);
      else if (act === 'left') queueDir(-1, 0);
      else if (act === 'right') queueDir(1, 0);
    },
    onPointerUp(_x, _y, dx, dy) {
      if (Math.hypot(dx, dy) > 24) {
        if (Math.abs(dx) > Math.abs(dy)) queueDir(dx > 0 ? 1 : -1, 0);
        else queueDir(0, dy > 0 ? 1 : -1);
      }
    }
  };
});
