window.S21Arcade.register('debris', (api) => {
  const { W, H, Sound, FX } = api;
  const TAGS = ['0xFF', 'NaN', 'NULL', 'ERR', 'SEG', '404', 'BIT'];
  const keys = {};
  const touch = {};

  let ship = null;
  let bullets = [];
  let rocks = [];
  let wave = 1;
  let score = 0;
  let fireCd = 0;

  function onKeyUp(e) {
    keys[e.code] = false;
  }
  window.addEventListener('keyup', onKeyUp);

  function wrap(obj) {
    if (obj.x < 0) obj.x += W;
    else if (obj.x >= W) obj.x -= W;
    if (obj.y < 0) obj.y += H;
    else if (obj.y >= H) obj.y -= H;
  }

  function makeRock(x, y, tier) {
    const r = tier === 3 ? 36 : tier === 2 ? 21 : 12;
    const spd = (4 - tier) * 38 + 30 + wave * 6;
    const ang = Math.random() * Math.PI * 2;
    const count = 9;
    const verts = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const rad = r * (0.78 + Math.random() * 0.34);
      verts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
    }
    return {
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      r, tier,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 2.2,
      verts,
      tag: TAGS[Math.floor(Math.random() * TAGS.length)]
    };
  }

  function spawnWave() {
    rocks = [];
    const total = 3 + wave;
    for (let i = 0; i < total; i++) {
      let x = 0, y = 0;
      do {
        x = Math.random() * W;
        y = Math.random() * H;
      } while (Math.hypot(x - ship.x, y - ship.y) < 140);
      rocks.push(makeRock(x, y, 3));
    }
  }

  function shoot() {
    if (fireCd > 0 || bullets.length >= 9) return;
    fireCd = 0.16;
    bullets.push({
      x: ship.x + Math.cos(ship.ang) * 16,
      y: ship.y + Math.sin(ship.ang) * 16,
      vx: ship.vx * 0.35 + Math.cos(ship.ang) * 470,
      vy: ship.vy * 0.35 + Math.sin(ship.ang) * 470,
      ttl: 1.15
    });
    Sound.laser();
  }

  function reset() {
    ship = { x: W / 2, y: H / 2, vx: 0, vy: 0, ang: -Math.PI / 2, inv: 1.5, shields: 3, thrusting: false };
    bullets = [];
    wave = 1;
    score = 0;
    fireCd = 0;
    spawnWave();
    api.setToolbar([]);
  }

  function update(dt, a) {
    if (fireCd > 0) fireCd -= dt;
    if (ship.inv > 0) ship.inv -= dt;

    const left = keys.ArrowLeft || keys.KeyA || touch.left;
    const right = keys.ArrowRight || keys.KeyD || touch.right;
    const up = keys.ArrowUp || keys.KeyW || touch.up;
    const down = keys.ArrowDown || keys.KeyS || touch.down;
    const fire = keys.Space || touch.fire;

    if (left) ship.ang -= 3.9 * dt;
    if (right) ship.ang += 3.9 * dt;
    ship.thrusting = Boolean(up);
    if (up) {
      ship.vx += Math.cos(ship.ang) * 290 * dt;
      ship.vy += Math.sin(ship.ang) * 290 * dt;
    }
    if (down) {
      ship.vx *= Math.pow(0.18, dt);
      ship.vy *= Math.pow(0.18, dt);
    }
    const maxSpd = 340;
    const curSpd = Math.hypot(ship.vx, ship.vy);
    if (curSpd > maxSpd) {
      ship.vx = (ship.vx / curSpd) * maxSpd;
      ship.vy = (ship.vy / curSpd) * maxSpd;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    wrap(ship);

    if (fire) shoot();

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.ttl -= dt;
      wrap(b);
      if (b.ttl <= 0) bullets.splice(i, 1);
    }

    for (let i = rocks.length - 1; i >= 0; i--) {
      const rk = rocks[i];
      rk.x += rk.vx * dt;
      rk.y += rk.vy * dt;
      rk.rot += rk.vrot * dt;
      wrap(rk);

      let destroyed = false;
      for (let j = bullets.length - 1; j >= 0; j--) {
        const b = bullets[j];
        if (Math.hypot(b.x - rk.x, b.y - rk.y) < rk.r + 4) {
          bullets.splice(j, 1);
          destroyed = true;
          score += rk.tier === 3 ? 25 : rk.tier === 2 ? 50 : 100;
          FX.burst(rk.x, rk.y, rk.tier === 1 ? '#ffd166' : '#ff3d81', 14, 180);
          Sound.explode();
          if (rk.tier > 1) {
            rocks.push(makeRock(rk.x, rk.y, rk.tier - 1));
            rocks.push(makeRock(rk.x, rk.y, rk.tier - 1));
          }
          rocks.splice(i, 1);
          break;
        }
      }
      if (destroyed) continue;

      if (ship.inv <= 0 && Math.hypot(ship.x - rk.x, ship.y - rk.y) < rk.r + 11) {
        ship.shields--;
        ship.inv = 2.2;
        ship.vx *= -0.4;
        ship.vy *= -0.4;
        FX.burst(ship.x, ship.y, '#00e5ff', 24, 220);
        FX.addShake(10);
        Sound.hurt();
        if (ship.shields <= 0) {
          Sound.gameover();
          a.gameOver(score);
          return;
        }
      }
    }

    if (rocks.length === 0) {
      wave++;
      ship.shields = Math.min(4, ship.shields + 1);
      score += 150;
      Sound.levelup();
      spawnWave();
    }

    a.setStats(score, `Setor ${wave}`, `Escudos: ${'◆'.repeat(ship.shields)}`);
  }

  function draw(c) {
    c.fillStyle = '#070611';
    c.fillRect(0, 0, W, H);

    // Grade sutil toroidal
    c.strokeStyle = 'rgba(40, 36, 77, 0.28)';
    c.lineWidth = 1;
    for (let x = 0; x <= W; x += 60) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y <= H; y += 60) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }

    for (const rk of rocks) {
      c.save();
      c.translate(rk.x, rk.y);
      c.rotate(rk.rot);
      c.strokeStyle = rk.tier === 3 ? '#ff3d81' : rk.tier === 2 ? '#b56bff' : '#ffd166';
      c.lineWidth = 2;
      c.beginPath();
      rk.verts.forEach((v, idx) => idx === 0 ? c.moveTo(v.x, v.y) : c.lineTo(v.x, v.y));
      c.closePath();
      c.stroke();
      if (rk.tier >= 2) {
        c.fillStyle = 'rgba(255, 255, 255, 0.45)';
        c.font = '10px monospace';
        c.textAlign = 'center';
        c.fillText(rk.tag, 0, 3);
      }
      c.restore();
    }

    c.fillStyle = '#00ff9d';
    for (const b of bullets) {
      c.beginPath();
      c.arc(b.x, b.y, 3.2, 0, Math.PI * 2);
      c.fill();
    }

    if (ship.inv <= 0 || Math.floor(ship.inv * 14) % 2 === 0) {
      c.save();
      c.translate(ship.x, ship.y);
      c.rotate(ship.ang);
      if (ship.thrusting) {
        c.fillStyle = '#ffd166';
        c.beginPath();
        c.moveTo(-12, -5);
        c.lineTo(-22 - Math.random() * 8, 0);
        c.lineTo(-12, 5);
        c.closePath();
        c.fill();
      }
      c.strokeStyle = '#00e5ff';
      c.shadowColor = '#00e5ff';
      c.shadowBlur = 12;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(16, 0);
      c.lineTo(-12, -10);
      c.lineTo(-7, 0);
      c.lineTo(-12, 10);
      c.closePath();
      c.stroke();
      c.restore();
    }
  }

  return {
    kicker: 'BIT DEBRIS • INÉRCIA',
    title: 'Bit Debris',
    desc: 'Destrua blocos corrompidos no espaço toroidal sem atrito.',
    hint: 'Teclado: A/D ou Setas giram • W/↑ acelera • Espaço dispara • P pausa',
    touchLayout: 'fps',
    reset, update, draw,
    onKeyDown(e) {
      if (e.code === 'Space') e.preventDefault();
      keys[e.code] = true;
    },
    onTouchHold(act, isDown) {
      touch[act] = isDown;
    },
    destroy() {
      window.removeEventListener('keyup', onKeyUp);
    }
  };
});
