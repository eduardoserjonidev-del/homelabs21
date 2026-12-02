window.S21Arcade.register('runner', (api) => {
  const { W, H, Keys, Sound, FX } = api;
  const GROUND_Y = 368;
  const GRAV = 1850;

  let p, obstacles, shards, buildings, speed, dist, bonusPts, spawnCd, shardCd, touchSlide, time;

  function initSkyline() {
    buildings = Array.from({ length: 18 }, (_, i) => ({
      x: i * 54,
      w: 36 + Math.random() * 28,
      h: 70 + Math.random() * 145,
      layer: i % 2
    }));
  }

  function tryJump() {
    if (p.coyote > 0 || p.jumpsLeft > 0) {
      p.vy = p.coyote > 0 ? -640 : -560;
      if (p.coyote <= 0) p.jumpsLeft--;
      else p.jumpsLeft = 1;
      p.coyote = 0;
      p.sliding = false;
      FX.burst(p.x, p.y, '#00e5ff', 8, 120);
      Sound.jump();
    }
  }

  function reset() {
    p = { x: 118, y: GROUND_Y, w: 28, h: 46, vy: 0, jumpsLeft: 2, coyote: 0.12, sliding: false, shield: false, invuln: 0 };
    obstacles = []; shards = [];
    speed = 315; dist = 0; bonusPts = 0; spawnCd = 1.1; shardCd = 0.7;
    touchSlide = false; time = 0;
    initSkyline();
    api.setToolbar([]);
  }

  function spawnObstacle() {
    const r = Math.random();
    if (r < 0.34) {
      // Laser suspenso (exige deslizar)
      obstacles.push({ kind: 'laser', x: W + 40, y: GROUND_Y - 78, w: 68, h: 46, color: '#ff3d81' });
    } else if (r < 0.68) {
      // Firewall baixo
      const h = 36 + Math.random() * 26;
      obstacles.push({ kind: 'wall', x: W + 40, y: GROUND_Y - h, w: 28, h, color: '#ff3d81' });
    } else {
      // Bloco duplo / alto (bom para pulo duplo)
      obstacles.push({ kind: 'tall', x: W + 40, y: GROUND_Y - 72, w: 32, h: 72, color: '#a855f7' });
    }
  }

  function update(dt, a) {
    time += dt;
    speed = Math.min(620, speed + dt * 7.5);
    dist += speed * dt * 0.055;

    // Parallax da cidade
    for (const b of buildings) {
      b.x -= speed * (b.layer ? 0.25 : 0.12) * dt;
      if (b.x + b.w < -10) {
        b.x = W + 20 + Math.random() * 40;
        b.h = 70 + Math.random() * 145;
      }
    }

    // Deslize
    const wantSlide = Boolean(Keys.ArrowDown || Keys.s || touchSlide);
    p.sliding = wantSlide && p.y >= GROUND_Y - 2;
    if (wantSlide && p.y < GROUND_Y) p.vy += GRAV * 1.4 * dt; // fast-fall responsivo

    // Física vertical + Coyote Time
    p.vy += GRAV * dt;
    p.y += p.vy * dt;
    if (p.y >= GROUND_Y) {
      p.y = GROUND_Y;
      p.vy = 0;
      p.jumpsLeft = 2;
      p.coyote = 0.1;
    } else {
      p.coyote = Math.max(0, p.coyote - dt);
    }
    if (p.invuln > 0) p.invuln -= dt;

    // Spawns
    spawnCd -= dt;
    if (spawnCd <= 0) {
      spawnObstacle();
      spawnCd = Math.max(0.68, 1.55 - (speed - 315) / 520) + Math.random() * 0.35;
    }

    shardCd -= dt;
    if (shardCd <= 0) {
      const isShield = !p.shield && Math.random() < 0.1;
      const y = GROUND_Y - (Math.random() < 0.5 ? 24 : 98);
      shards.push({ x: W + 30, y, shield: isShield });
      shardCd = 0.85 + Math.random() * 0.7;
    }

    const curH = p.sliding ? 24 : p.h;
    const px1 = p.x - p.w / 2 + 4, py1 = p.y - curH + 4;
    const px2 = p.x + p.w / 2 - 4, py2 = p.y - 2;

    // Obstáculos
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.x -= speed * dt;
      if (o.x + o.w < -40) { obstacles.splice(i, 1); continue; }

      if (p.invuln <= 0 && px2 > o.x && px1 < o.x + o.w && py2 > o.y && py1 < o.y + o.h) {
        if (p.shield) {
          p.shield = false;
          p.invuln = 0.9;
          FX.burst(p.x, p.y - curH / 2, '#39ff9c', 20, 200);
          FX.addShake(6);
          Sound.hurt();
          a.showToast('Escudo absorveu o impacto!');
          obstacles.splice(i, 1);
        } else {
          FX.burst(p.x, p.y - curH / 2, '#ff3d81', 26, 220);
          FX.addShake(9);
          Sound.gameover();
          a.gameOver(Math.floor(dist) + bonusPts, `Percorreu ${Math.floor(dist)}m em velocidade ${(speed / 315).toFixed(1)}x.`);
          return;
        }
      }
    }

    // Fragmentos de dados & Escudo
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.x -= speed * dt;
      if (s.x < -20) { shards.splice(i, 1); continue; }
      if (Math.abs(s.x - p.x) < 24 && Math.abs(s.y - (p.y - curH / 2)) < 26) {
        if (s.shield) {
          p.shield = true;
          Sound.levelup();
          a.showToast('Escudo Cibernético ativo!');
        } else {
          bonusPts += 25;
          Sound.eat();
        }
        FX.burst(s.x, s.y, s.shield ? '#39ff9c' : '#ffd166', 10, 140);
        shards.splice(i, 1);
      }
    }

    const total = Math.floor(dist) + bonusPts;
    a.setStats(total, 'Vel / Escudo', `${(speed / 315).toFixed(1)}x • ${p.shield ? 'ON' : 'OFF'}`);
  }

  function draw(c) {
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070513'); bg.addColorStop(1, '#140f2d');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);

    // Sol Synthwave sutil
    c.fillStyle = 'rgba(255, 61, 129, 0.14)';
    c.beginPath(); c.arc(W - 140, 120, 58, 0, Math.PI * 2); c.fill();

    // Prédios parallax
    for (const b of buildings) {
      c.fillStyle = b.layer ? 'rgba(28, 24, 56, 0.9)' : 'rgba(18, 15, 38, 0.85)';
      c.fillRect(b.x, GROUND_Y - b.h, b.w, b.h);
    }

    // Pista neon
    c.fillStyle = '#090716';
    c.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    c.strokeStyle = '#00e5ff'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(0, GROUND_Y); c.lineTo(W, GROUND_Y); c.stroke();

    const offset = (time * speed) % 40;
    c.strokeStyle = 'rgba(0, 229, 255, 0.22)'; c.lineWidth = 1;
    for (let x = -offset; x < W; x += 40) {
      c.beginPath(); c.moveTo(x, GROUND_Y); c.lineTo(x - 28, H); c.stroke();
    }

    // Fragmentos
    for (const s of shards) {
      c.save();
      c.fillStyle = s.shield ? '#39ff9c' : '#ffd166';
      c.shadowColor = c.fillStyle; c.shadowBlur = 12;
      c.beginPath(); c.arc(s.x, s.y + Math.sin(time * 6) * 4, s.shield ? 9 : 6, 0, Math.PI * 2); c.fill();
      c.restore();
    }

    // Obstáculos
    for (const o of obstacles) {
      c.save();
      c.fillStyle = o.color;
      c.shadowColor = o.color; c.shadowBlur = 12;
      c.fillRect(o.x, o.y, o.w, o.h);
      if (o.kind === 'laser') {
        c.fillStyle = '#ffffff';
        c.fillRect(o.x + 4, o.y + o.h - 6, o.w - 8, 3);
      }
      c.restore();
    }

    // Jogador
    const curH = p.sliding ? 24 : p.h;
    if (p.invuln <= 0 || Math.floor(p.invuln * 16) % 2 === 0) {
      c.save();
      c.shadowColor = '#00e5ff'; c.shadowBlur = 14;
      c.fillStyle = '#00e5ff';
      c.fillRect(p.x - p.w / 2, p.y - curH, p.w, curH);
      c.fillStyle = '#ff3d81';
      c.fillRect(p.x - p.w / 2 + 6, p.y - curH + 6, p.w - 10, 6);
      if (p.shield) {
        c.strokeStyle = '#39ff9c'; c.lineWidth = 2.5;
        c.beginPath(); c.arc(p.x, p.y - curH / 2, 26, 0, Math.PI * 2); c.stroke();
      }
      c.restore();
    }
  }

  return {
    kicker: 'NEON RUNNER • OVERDRIVE',
    title: 'Neon Runner',
    desc: 'Corra pela rede saltando firewalls (com pulo duplo), deslize sob lasers suspensos e colete fragmentos de dados.',
    hint: 'Teclado: Espaço/↑/W pula (2x) • ↓/S desliza • Celular: toque pula, deslize p/ baixo ou use os botões',
    touchLayout: 'runner',
    reset, update, draw,
    onKeyDown(e) {
      const k = e.key.toLowerCase();
      if (e.code === 'Space' || k === 'arrowup' || k === 'w') tryJump();
    },
    onTouchAction(act) { if (act === 'jump') tryJump(); },
    onTouchHold(act, pressed) { if (act === 'slide') touchSlide = pressed; },
    onPointerDown() { tryJump(); }
  };
});
