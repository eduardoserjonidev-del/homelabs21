window.S21Arcade.register('breaker', (api) => {
  const { W, H, Keys, Sound, FX } = api;
  const COLORS = ['#ff3d81', '#a855f7', '#00e5ff', '#39ff9c', '#ffd166'];

  let paddle, balls, bricks, powerups, lasers;
  let score, lives, level, combo, laserCd;

  function buildLevel(lv) {
    bricks = [];
    const rows = Math.min(6, 4 + Math.floor(lv / 2));
    const cols = 10;
    const bw = 62, bh = 20, gap = 6;
    const ox = (W - (cols * bw + (cols - 1) * gap)) / 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (lv % 3 === 2 && (r + c) % 5 === 0) continue;
        if (lv % 3 === 0 && (c === 4 || c === 5) && r > 1) continue;
        const hp = r === 0 ? Math.min(3, 1 + Math.ceil(lv / 2)) : r === 1 ? 2 : 1;
        bricks.push({
          x: ox + c * (bw + gap), y: 48 + r * (bh + gap),
          w: bw, h: bh, hp, maxHp: hp, color: COLORS[r % COLORS.length]
        });
      }
    }
  }

  function spawnBall(stuck = true, x = paddle.x, y = paddle.y - 16) {
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 0.65;
    const spd = Math.min(480, 345 + (level - 1) * 20);
    balls.push({ x, y, r: 7, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, stuck });
  }

  function launchBalls() {
    let launched = false;
    balls.forEach((b) => { if (b.stuck) { b.stuck = false; launched = true; } });
    if (launched) Sound.click();
  }

  function hitBrick(idx) {
    const br = bricks[idx];
    if (!br) return;
    br.hp--;
    if (br.hp <= 0) {
      combo++;
      score += (15 + br.maxHp * 10) + Math.min(50, combo * 3);
      FX.burst(br.x + br.w / 2, br.y + br.h / 2, br.color, 12, 160);
      FX.addShake(2.2);
      Sound.explode();
      if (Math.random() < 0.16) {
        const pool = ['multi', 'wide', 'laser', 'life'];
        const kind = pool[Math.floor(Math.random() * (Math.random() < 0.15 ? 4 : 3))];
        powerups.push({ x: br.x + br.w / 2, y: br.y + br.h / 2, vy: 130, kind });
      }
      bricks.splice(idx, 1);
    } else {
      FX.burst(br.x + br.w / 2, br.y + br.h / 2, '#ffffff', 5, 90);
      Sound.hit();
    }
  }

  function reset() {
    paddle = { x: W / 2, y: H - 34, w: 112, h: 14, baseW: 112, wideTimer: 0, laserTimer: 0 };
    balls = []; powerups = []; lasers = [];
    score = 0; lives = 3; level = 1; combo = 0; laserCd = 0;
    buildLevel(1);
    spawnBall(true);
    api.setToolbar([{ label: 'Lançar Bola (Espaço/Clique)', active: true, onClick: launchBalls }]);
  }

  function update(dt, a) {
    const dir = (Keys.ArrowRight || Keys.d ? 1 : 0) - (Keys.ArrowLeft || Keys.a ? 1 : 0);
    if (dir !== 0) paddle.x += dir * 500 * dt;
    paddle.w = paddle.wideTimer > 0 ? 158 : paddle.baseW;
    paddle.x = Math.max(paddle.w / 2 + 6, Math.min(W - paddle.w / 2 - 6, paddle.x));

    if (paddle.wideTimer > 0) paddle.wideTimer -= dt;
    if (paddle.laserTimer > 0) {
      paddle.laserTimer -= dt;
      laserCd -= dt;
      if (laserCd <= 0) {
        laserCd = 0.28;
        lasers.push({ x: paddle.x - paddle.w / 2 + 10, y: paddle.y - 10, vy: -580 });
        lasers.push({ x: paddle.x + paddle.w / 2 - 10, y: paddle.y - 10, vy: -580 });
        Sound.laser();
      }
    }

    if (Keys.Space || Keys[' ']) launchBalls();

    for (let i = lasers.length - 1; i >= 0; i--) {
      const l = lasers[i];
      l.y += l.vy * dt;
      if (l.y < 0) { lasers.splice(i, 1); continue; }
      for (let j = bricks.length - 1; j >= 0; j--) {
        const br = bricks[j];
        if (l.x >= br.x && l.x <= br.x + br.w && l.y >= br.y && l.y <= br.y + br.h) {
          hitBrick(j);
          lasers.splice(i, 1);
          break;
        }
      }
    }

    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      if (b.stuck) { b.x = paddle.x; b.y = paddle.y - 16; continue; }

      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx); Sound.hit(); }
      if (b.x + b.r > W) { b.x = W - b.r; b.vx = -Math.abs(b.vx); Sound.hit(); }
      if (b.y - b.r < 0) { b.y = b.r; b.vy = Math.abs(b.vy); Sound.hit(); }

      if (
        b.vy > 0 &&
        b.y + b.r >= paddle.y - paddle.h / 2 &&
        b.y - b.r <= paddle.y + paddle.h / 2 &&
        b.x >= paddle.x - paddle.w / 2 - 5 &&
        b.x <= paddle.x + paddle.w / 2 + 5
      ) {
        const rel = Math.max(-1, Math.min(1, (b.x - paddle.x) / (paddle.w / 2)));
        const spd = Math.min(540, Math.hypot(b.vx, b.vy) * 1.015);
        const ang = -Math.PI / 2 + rel * 1.15;
        b.vx = Math.cos(ang) * spd;
        b.vy = Math.sin(ang) * spd;
        b.y = paddle.y - paddle.h / 2 - b.r;
        combo = 0;
        FX.burst(b.x, paddle.y - 6, '#00e5ff', 6, 90);
        Sound.click();
      }

      for (let j = bricks.length - 1; j >= 0; j--) {
        const br = bricks[j];
        const cx = Math.max(br.x, Math.min(b.x, br.x + br.w));
        const cy = Math.max(br.y, Math.min(b.y, br.y + br.h));
        if (Math.hypot(b.x - cx, b.y - cy) <= b.r) {
          const ox = Math.min(Math.abs(b.x - br.x), Math.abs(b.x - (br.x + br.w)));
          const oy = Math.min(Math.abs(b.y - br.y), Math.abs(b.y - (br.y + br.h)));
          if (ox < oy) b.vx *= -1; else b.vy *= -1;
          if (Math.abs(b.vy) < 90) b.vy = (b.vy < 0 ? -1 : 1) * 95;
          hitBrick(j);
          break;
        }
      }

      if (b.y - b.r > H) balls.splice(i, 1);
    }

    if (balls.length === 0) {
      lives--;
      combo = 0;
      FX.addShake(7);
      Sound.hurt();
      if (lives <= 0) {
        Sound.gameover();
        a.gameOver(score, `Firewall encerrado no Nível ${level}.`);
        return;
      }
      spawnBall(true);
    }

    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.y += p.vy * dt;
      if (p.y > H + 15) { powerups.splice(i, 1); continue; }
      if (Math.abs(p.x - paddle.x) < paddle.w / 2 + 12 && Math.abs(p.y - paddle.y) < 18) {
        if (p.kind === 'multi' && balls.length < 6) {
          const ref = balls[0] || { x: paddle.x, y: paddle.y - 20 };
          spawnBall(false, ref.x, ref.y);
          spawnBall(false, ref.x, ref.y);
          a.showToast('MULTI-BOLA ativada!');
        } else if (p.kind === 'wide') {
          paddle.wideTimer = 10;
          a.showToast('Barra Expandida (10s)!');
        } else if (p.kind === 'laser') {
          paddle.laserTimer = 8;
          a.showToast('Canhões Laser (8s)!');
        } else if (p.kind === 'life') {
          lives = Math.min(5, lives + 1);
          a.showToast('+1 Vida extra!');
        }
        Sound.bonus();
        FX.burst(paddle.x, paddle.y, '#39ff9c', 14, 150);
        powerups.splice(i, 1);
      }
    }

    if (bricks.length === 0) {
      level++;
      score += 150;
      balls = [];
      lasers = [];
      powerups = [];
      buildLevel(level);
      spawnBall(true);
      Sound.levelup();
      a.showToast(`Firewall Nível ${level}! +150 pts`);
    }

    a.setStats(score, 'Nível / Vidas', `Nv.${level} • ${'♥'.repeat(lives)}`);
  }

  function draw(c) {
    c.fillStyle = '#070611'; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(40, 36, 77, 0.25)'; c.lineWidth = 1;
    for (let x = 0; x < W; x += 36) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }

    for (const br of bricks) {
      c.save();
      c.globalAlpha = 0.45 + 0.55 * (br.hp / br.maxHp);
      c.fillStyle = br.color;
      c.fillRect(br.x, br.y, br.w, br.h);
      c.strokeStyle = 'rgba(255,255,255,0.28)';
      c.strokeRect(br.x + 1, br.y + 1, br.w - 2, br.h - 2);
      c.restore();
    }

    const pLabels = { multi: ['2X', '#00e5ff'], wide: ['↔', '#39ff9c'], laser: ['⚡', '#ff3d81'], life: ['+1', '#ffd166'] };
    for (const p of powerups) {
      const [txt, col] = pLabels[p.kind];
      c.fillStyle = col; c.fillRect(p.x - 11, p.y - 9, 22, 18);
      c.fillStyle = '#090814'; c.font = 'bold 10px JetBrains Mono, monospace'; c.textAlign = 'center';
      c.fillText(txt, p.x, p.y + 4);
    }

    c.fillStyle = '#ff3d81';
    for (const l of lasers) c.fillRect(l.x - 2, l.y - 10, 4, 14);

    // Barra do jogador
    c.save();
    c.shadowColor = paddle.laserTimer > 0 ? '#ff3d81' : '#00e5ff'; c.shadowBlur = 14;
    c.fillStyle = paddle.laserTimer > 0 ? '#ff3d81' : '#00e5ff';
    c.fillRect(paddle.x - paddle.w / 2, paddle.y - paddle.h / 2, paddle.w, paddle.h);
    c.restore();

    // Bolas
    for (const b of balls) {
      c.save();
      c.shadowColor = '#ffffff'; c.shadowBlur = 10;
      c.fillStyle = '#f4f3ff';
      c.beginPath(); c.arc(b.x, b.y, b.r, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }

  return {
    kicker: 'FIREWALL BREAKER • ARKANOID NEON',
    title: 'Firewall Breaker',
    desc: 'Quebre todas as camadas do firewall usando rebote angular, multi-bola, barra expandida e canhões laser.',
    hint: 'Mouse/Dedo: arraste para mover • Clique/Espaço lança a bola • Teclado: ← → ou A/D',
    touchLayout: 'canvas',
    reset, update, draw,
    onPointerDown(x) { paddle.x = x; launchBalls(); },
    onPointerMove(x) { paddle.x = x; }
  };
});
