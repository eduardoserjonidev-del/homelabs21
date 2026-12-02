window.S21Arcade.register('invaders', (api) => {
  const { W, H, Keys, Sound, FX } = api;
  let player, bullets, enemyBullets, enemies, shields, powerups;
  let formationDir = 1, wave = 1, score = 0, enemyFireTimer = 0.9;
  let touch = { left: false, right: false, fire: false };
  const stars = Array.from({ length: 48 }, () => ({
    x: Math.random() * W, y: Math.random() * H, s: 1 + Math.random() * 1.5, v: 18 + Math.random() * 38
  }));

  function buildShields() {
    shields = [];
    for (const bx of [140, 360, 580]) {
      for (let r = 0; r < 3; r++) {
        for (let c = -3; c <= 3; c++) {
          if (r === 2 && Math.abs(c) <= 1) continue;
          shields.push({ x: bx + c * 10 - 5, y: H - 102 + r * 9, w: 9, h: 8, hp: 2 });
        }
      }
    }
  }

  function spawnWave(num) {
    enemies = [];
    formationDir = 1;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 9; c++) {
        const type = r === 0 ? 'elite' : r === 1 ? 'tank' : 'scout';
        enemies.push({
          x: 110 + c * 58, y: 54 + r * 40, w: 30, h: 20, type,
          hp: type === 'tank' ? 2 : 1,
          pts: type === 'elite' ? 40 : type === 'tank' ? 25 : 15
        });
      }
    }
    enemyFireTimer = Math.max(0.35, 1.0 - num * 0.08);
  }

  function reset() {
    player = { x: W / 2, y: H - 40, w: 42, h: 18, vx: 0, cd: 0, lives: 3, invuln: 0, dual: 0 };
    bullets = []; enemyBullets = []; powerups = [];
    wave = 1; score = 0;
    touch = { left: false, right: false, fire: false };
    buildShields();
    spawnWave(1);
    api.setToolbar([]);
  }

  function fire() {
    if (player.cd > 0) return;
    player.cd = player.dual > 0 ? 0.16 : 0.21;
    if (player.dual > 0) {
      bullets.push({ x: player.x - 13, y: player.y - 12, vy: -520 });
      bullets.push({ x: player.x + 13, y: player.y - 12, vy: -520 });
    } else {
      bullets.push({ x: player.x, y: player.y - 14, vy: -520 });
    }
    Sound.shoot();
  }

  function update(dt, a) {
    for (const st of stars) {
      st.y += st.v * dt;
      if (st.y > H) { st.y = 0; st.x = Math.random() * W; }
    }

    const moveL = Keys.ArrowLeft || Keys.a || touch.left;
    const moveR = Keys.ArrowRight || Keys.d || touch.right;
    const targetVx = (moveR ? 1 : 0) * 350 - (moveL ? 1 : 0) * 350;
    player.vx += (targetVx - player.vx) * Math.min(1, dt * 16);
    player.x = Math.max(28, Math.min(W - 28, player.x + player.vx * dt));

    if (player.cd > 0) player.cd -= dt;
    if (player.invuln > 0) player.invuln -= dt;
    if (player.dual > 0) player.dual -= dt;

    if (Keys.Space || Keys[' '] || Keys.ArrowUp || Keys.w || touch.fire) fire();

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.y += b.vy * dt;
      if (b.y < -12) { bullets.splice(i, 1); continue; }

      let hit = false;
      for (let s = shields.length - 1; s >= 0; s--) {
        const sh = shields[s];
        if (b.x > sh.x && b.x < sh.x + sh.w && b.y > sh.y && b.y < sh.y + sh.h) {
          if (--sh.hp <= 0) shields.splice(s, 1);
          bullets.splice(i, 1); hit = true; break;
        }
      }
      if (hit) continue;

      for (let e = enemies.length - 1; e >= 0; e--) {
        const en = enemies[e];
        if (Math.abs(b.x - en.x) < en.w / 2 && Math.abs(b.y - en.y) < en.h / 2) {
          bullets.splice(i, 1);
          if (--en.hp <= 0) {
            score += en.pts;
            const col = en.type === 'elite' ? '#ff3d81' : en.type === 'tank' ? '#ffd166' : '#00e5ff';
            FX.burst(en.x, en.y, col, 14, 165);
            FX.addShake(2.8);
            Sound.explode();
            if (Math.random() < 0.12) {
              powerups.push({ x: en.x, y: en.y, vy: 110, kind: Math.random() < 0.72 ? 'dual' : 'life' });
            }
            enemies.splice(e, 1);
          } else {
            FX.burst(b.x, b.y, '#ffd166', 6, 90);
            Sound.hit();
          }
          break;
        }
      }
    }

    const speed = (36 + wave * 11) * (1 + (36 - enemies.length) * 0.055);
    let edge = false;
    for (const en of enemies) {
      en.x += formationDir * speed * dt;
      if (en.x < 28 || en.x > W - 28) edge = true;
    }
    if (edge) {
      formationDir *= -1;
      for (const en of enemies) {
        en.y += 18;
        if (en.y > H - 68) { Sound.gameover(); a.gameOver(score); return; }
      }
    }

    enemyFireTimer -= dt;
    if (enemyFireTimer <= 0 && enemies.length) {
      const sh = enemies[Math.floor(Math.random() * enemies.length)];
      enemyBullets.push({ x: sh.x, y: sh.y + 12, vy: 220 + wave * 18 });
      enemyFireTimer = Math.max(0.28, 0.95 - wave * 0.08);
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const eb = enemyBullets[i];
      eb.y += eb.vy * dt;
      if (eb.y > H + 12) { enemyBullets.splice(i, 1); continue; }

      let blocked = false;
      for (let s = shields.length - 1; s >= 0; s--) {
        const sh = shields[s];
        if (eb.x > sh.x && eb.x < sh.x + sh.w && eb.y > sh.y && eb.y < sh.y + sh.h) {
          if (--sh.hp <= 0) shields.splice(s, 1);
          FX.burst(eb.x, eb.y, '#39ff9c', 5, 80);
          enemyBullets.splice(i, 1); blocked = true; break;
        }
      }
      if (blocked) continue;

      if (player.invuln <= 0 && Math.abs(eb.x - player.x) < player.w * 0.5 && Math.abs(eb.y - player.y) < player.h * 0.7) {
        enemyBullets.splice(i, 1);
        player.lives--; player.invuln = 1.4;
        FX.burst(player.x, player.y, '#ff3d81', 20, 190);
        FX.addShake(8);
        Sound.hurt();
        if (player.lives <= 0) { Sound.gameover(); a.gameOver(score); return; }
      }
    }

    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.y += p.vy * dt;
      if (p.y > H + 15) { powerups.splice(i, 1); continue; }
      if (Math.abs(p.x - player.x) < 28 && Math.abs(p.y - player.y) < 22) {
        if (p.kind === 'dual') { player.dual = 7.5; a.showToast('Tiro Duplo 2X ativado!'); }
        else { player.lives = Math.min(5, player.lives + 1); a.showToast('+1 Vida recuperada!'); }
        Sound.bonus();
        FX.burst(player.x, player.y, '#39ff9c', 14, 150);
        powerups.splice(i, 1);
      }
    }

    if (enemies.length === 0) {
      wave++; score += 100;
      Sound.levelup();
      a.showToast(`Onda ${wave} iniciada!`);
      spawnWave(wave);
    }

    a.setStats(score, 'Onda / Vidas', `W${wave} • ${'♥'.repeat(player.lives)}`);
  }

  function draw(c) {
    c.fillStyle = '#070611'; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(166, 161, 200, 0.45)';
    for (const st of stars) c.fillRect(st.x, st.y, st.s, st.s);

    for (const sh of shields) {
      c.fillStyle = sh.hp === 2 ? '#39ff9c' : 'rgba(57, 255, 156, 0.45)';
      c.fillRect(sh.x, sh.y, sh.w, sh.h);
    }

    for (const en of enemies) {
      c.fillStyle = en.type === 'elite' ? '#ff3d81' : en.type === 'tank' ? '#ffd166' : '#00e5ff';
      c.fillRect(en.x - 13, en.y - 7, 26, 12);
      c.fillRect(en.x - 8, en.y - 11, 16, 4);
      c.fillRect(en.x - 15, en.y + 3, 5, 5);
      c.fillRect(en.x + 10, en.y + 3, 5, 5);
      c.fillStyle = '#090814';
      c.fillRect(en.x - 6, en.y - 3, 4, 4);
      c.fillRect(en.x + 2, en.y - 3, 4, 4);
    }

    for (const p of powerups) {
      c.fillStyle = p.kind === 'dual' ? '#00e5ff' : '#39ff9c';
      c.fillRect(p.x - 9, p.y - 9, 18, 18);
      c.fillStyle = '#090814';
      c.font = 'bold 11px JetBrains Mono, monospace';
      c.textAlign = 'center';
      c.fillText(p.kind === 'dual' ? '2X' : '+1', p.x, p.y + 4);
    }

    c.fillStyle = '#00e5ff';
    for (const b of bullets) c.fillRect(b.x - 2, b.y - 8, 4, 14);
    c.fillStyle = '#ff3d81';
    for (const eb of enemyBullets) c.fillRect(eb.x - 2.5, eb.y - 6, 5, 12);

    if (player.invuln <= 0 || Math.floor(player.invuln * 14) % 2 === 0) {
      c.save();
      c.shadowColor = player.dual > 0 ? '#ffd166' : '#00e5ff'; c.shadowBlur = 14;
      c.fillStyle = player.dual > 0 ? '#ffd166' : '#00e5ff';
      c.beginPath();
      c.moveTo(player.x, player.y - 14);
      c.lineTo(player.x + 21, player.y + 10);
      c.lineTo(player.x + 6, player.y + 6);
      c.lineTo(player.x, player.y + 12);
      c.lineTo(player.x - 6, player.y + 6);
      c.lineTo(player.x - 21, player.y + 10);
      c.closePath();
      c.fill();
      c.restore();
    }
  }

  return {
    kicker: 'PACKET INVADERS • FIREWALL DEFENSE',
    title: 'Packet Invaders',
    desc: 'Destrua ondas de pacotes maliciosos, proteja o firewall e colete power-ups 2X e +1 vida.',
    hint: 'Teclado: ← → ou A/D movem • Espaço atira • Celular: botões abaixo',
    touchLayout: 'shooter',
    reset, update, draw,
    onTouchHold(act, pressed) { if (act in touch) touch[act] = pressed; }
  };
});
