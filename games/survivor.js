window.S21Arcade.register('survivor', (api) => {
  const { W, H, Keys, Sound, FX } = api;
  const WORLD_W = 1600;
  const WORLD_H = 1200;

  const UPGRADE_POOL = [
    { id: 'rate',   title: 'Overclock CPU',    desc: '+25% velocidade de disparo',   color: '#00e5ff', apply: (p) => { p.fireRate *= 0.8; } },
    { id: 'multi',  title: 'Multithreading',   desc: '+1 projétil simultâneo',       color: '#ff3d81', apply: (p) => { p.projectiles = Math.min(6, p.projectiles + 1); } },
    { id: 'orbs',   title: 'Escudo Orbital',   desc: '+1 orbe giratório de plasma',  color: '#39ff9c', apply: (p) => { p.orbs = Math.min(5, p.orbs + 1); } },
    { id: 'emp',    title: 'Pulso EMP',        desc: 'Onda elétrica periódica AOE',  color: '#ffd166', apply: (p) => { p.empLevel++; } },
    { id: 'magnet', title: 'Imã de Dados',     desc: '+50% alcance de coleta XP',    color: '#7cf3ff', apply: (p) => { p.magnet += 55; } },
    { id: 'patch',  title: 'Patch de Kernel',  desc: '+35 HP e +14% velocidade',     color: '#a855f7', apply: (p) => { p.maxHp += 20; p.hp = Math.min(p.maxHp, p.hp + 35); p.speed *= 1.14; } }
  ];

  let p = null;
  let cam = { x: 0, y: 0 };
  let enemies = [];
  let bullets = [];
  let gems = [];
  let empRings = [];
  let elapsed = 0;
  let score = 0;
  let kills = 0;
  let spawnTimer = 0;
  let bossTimer = 40;
  let choosing = false;
  let choices = [];
  let choiceRects = [];
  let joy = { active: false, ox: 0, oy: 0, cx: 0, cy: 0 };

  function reset() {
    p = {
      x: WORLD_W / 2, y: WORLD_H / 2, r: 14,
      hp: 100, maxHp: 100, speed: 215,
      xp: 0, nextXp: 40, level: 1,
      fireCd: 0, fireRate: 0.42, projectiles: 1, dmg: 22,
      orbs: 1, orbAngle: 0, empLevel: 0, empCd: 3.5,
      magnet: 95, invuln: 0
    };
    cam = { x: p.x - W / 2, y: p.y - H / 2 };
    enemies = [];
    bullets = [];
    gems = [];
    empRings = [];
    elapsed = 0;
    score = 0;
    kills = 0;
    spawnTimer = 0.5;
    bossTimer = 38;
    choosing = false;
    choices = [];
    joy.active = false;
    api.setToolbar([]);
  }

  function openLevelUp() {
    choosing = true;
    Sound.levelup();
    const shuffled = [...UPGRADE_POOL].sort(() => Math.random() - 0.5);
    choices = shuffled.slice(0, 3);
    choiceRects = choices.map((_, i) => ({
      x: 52 + i * 212, y: 155, w: 192, h: 158
    }));
  }

  function pickUpgrade(idx) {
    if (!choosing || !choices[idx]) return;
    choices[idx].apply(p);
    api.showToast(`Upgrade ativo: ${choices[idx].title}`);
    Sound.bonus();
    choosing = false;
    choices = [];
  }

  function spawnEnemy(isBoss = false) {
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.max(W, H) * 0.62;
    const x = Math.max(24, Math.min(WORLD_W - 24, p.x + Math.cos(ang) * dist));
    const y = Math.max(24, Math.min(WORLD_H - 24, p.y + Math.sin(ang) * dist));
    const diff = 1 + elapsed / 55;
    enemies.push({
      x, y,
      r: isBoss ? 22 : 10 + (Math.random() > 0.75 ? 4 : 0),
      hp: isBoss ? 260 * diff : 24 * diff,
      maxHp: isBoss ? 260 * diff : 24 * diff,
      spd: isBoss ? 86 : 75 + Math.random() * 42 + elapsed * 0.35,
      boss: isBoss,
      color: isBoss ? '#ffd166' : Math.random() > 0.5 ? '#ff3d81' : '#a855f7',
      xp: isBoss ? 65 : 10
    });
    if (isBoss) api.showToast('MINI-BOSS KERNEL PANIC DETECTADO!');
  }

  function update(dt, a) {
    if (choosing) return;

    elapsed += dt;
    if (p.invuln > 0) p.invuln -= dt;

    // Movimento: Teclado ou Joystick Virtual
    let mx = (Keys.ArrowRight || Keys.d ? 1 : 0) - (Keys.ArrowLeft || Keys.a ? 1 : 0);
    let my = (Keys.ArrowDown || Keys.s ? 1 : 0) - (Keys.ArrowUp || Keys.w ? 1 : 0);
    if (joy.active) {
      const jx = joy.cx - joy.ox;
      const jy = joy.cy - joy.oy;
      const jlen = Math.hypot(jx, jy);
      if (jlen > 6) { mx = jx / jlen; my = jy / jlen; }
    }
    const mlen = Math.hypot(mx, my);
    if (mlen > 0) {
      p.x = Math.max(20, Math.min(WORLD_W - 20, p.x + (mx / mlen) * p.speed * dt));
      p.y = Math.max(20, Math.min(WORLD_H - 20, p.y + (my / mlen) * p.speed * dt));
    }

    // Câmera suave (lerp)
    const tx = Math.max(0, Math.min(WORLD_W - W, p.x - W / 2));
    const ty = Math.max(0, Math.min(WORLD_H - H, p.y - H / 2));
    cam.x += (tx - cam.x) * Math.min(1, dt * 8);
    cam.y += (ty - cam.y) * Math.min(1, dt * 8);

    // Spawn de hordas + Mini-Boss
    spawnTimer -= dt;
    if (spawnTimer <= 0 && enemies.length < 75) {
      const pack = 1 + Math.floor(elapsed / 28);
      for (let i = 0; i < pack; i++) spawnEnemy(false);
      spawnTimer = Math.max(0.28, 1.05 - elapsed * 0.008);
    }
    bossTimer -= dt;
    if (bossTimer <= 0) {
      spawnEnemy(true);
      bossTimer = 42;
    }

    // Auto-tiro no inimigo mais próximo
    p.fireCd -= dt;
    if (p.fireCd <= 0 && enemies.length > 0) {
      let nearest = null, bestD = 360;
      for (const e of enemies) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < bestD) { bestD = d; nearest = e; }
      }
      if (nearest) {
        p.fireCd = p.fireRate;
        const baseAng = Math.atan2(nearest.y - p.y, nearest.x - p.x);
        const spread = 0.16;
        for (let i = 0; i < p.projectiles; i++) {
          const offset = (i - (p.projectiles - 1) / 2) * spread;
          const ang = baseAng + offset;
          bullets.push({ x: p.x, y: p.y, vx: Math.cos(ang) * 480, vy: Math.sin(ang) * 480, life: 1.0 });
        }
        Sound.laser();
      }
    }

    // Pulso EMP periódico
    if (p.empLevel > 0) {
      p.empCd -= dt;
      if (p.empCd <= 0) {
        p.empCd = Math.max(1.8, 4.2 - p.empLevel * 0.45);
        const radius = 120 + p.empLevel * 24;
        empRings.push({ x: p.x, y: p.y, r: 10, maxR: radius, life: 0.35, maxLife: 0.35 });
        for (const e of enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) <= radius) e.hp -= 28 * p.empLevel;
        }
        Sound.plasma();
      }
    }

    // Escudo Orbital
    p.orbAngle += dt * 3.4;
    const orbR = 54;

    // Projéteis
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0) { bullets.splice(i, 1); continue; }
      for (const e of enemies) {
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + 5) {
          e.hp -= p.dmg;
          FX.burst(b.x - cam.x, b.y - cam.y, '#00e5ff', 4, 90);
          bullets.splice(i, 1);
          break;
        }
      }
    }

    // Inimigos
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const dx = p.x - e.x; const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.x += (dx / d) * e.spd * dt;
      e.y += (dy / d) * e.spd * dt;

      // Dano pelos orbes orbitais
      for (let o = 0; o < p.orbs; o++) {
        const ang = p.orbAngle + (o * Math.PI * 2) / p.orbs;
        const ox = p.x + Math.cos(ang) * orbR;
        const oy = p.y + Math.sin(ang) * orbR;
        if (Math.hypot(e.x - ox, e.y - oy) < e.r + 9) {
          e.hp -= 55 * dt;
        }
      }

      // Colisão com jogador
      if (d < e.r + p.r && p.invuln <= 0) {
        p.hp -= e.boss ? 22 : 12;
        p.invuln = 0.55;
        FX.addShake(6);
        Sound.hurt();
        if (p.hp <= 0) {
          p.hp = 0;
          Sound.gameover();
          a.gameOver(score, `Sobreviveu ${Math.floor(elapsed)}s • Nível ${p.level} • ${kills} bugs eliminados.`);
          return;
        }
      }

      if (e.hp <= 0) {
        kills++;
        score += e.boss ? 250 : 15;
        gems.push({ x: e.x, y: e.y, val: e.xp, big: e.boss });
        FX.burst(e.x - cam.x, e.y - cam.y, e.color, e.boss ? 22 : 8, 140);
        if (e.boss) Sound.explode(); else Sound.hit();
        enemies.splice(i, 1);
      }
    }

    // Gemas de XP magnéticas
    for (let i = gems.length - 1; i >= 0; i--) {
      const g = gems[i];
      const dx = p.x - g.x; const dy = p.y - g.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < p.magnet) {
        g.x += (dx / d) * 340 * dt;
        g.y += (dy / d) * 340 * dt;
      }
      if (d < p.r + 10) {
        p.xp += g.val;
        Sound.eat();
        gems.splice(i, 1);
        if (p.xp >= p.nextXp) {
          p.xp -= p.nextXp;
          p.level++;
          p.nextXp = Math.round(p.nextXp * 1.38);
          openLevelUp();
        }
      }
    }

    for (let i = empRings.length - 1; i >= 0; i--) {
      const r = empRings[i]; r.life -= dt;
      r.r = r.maxR * (1 - r.life / r.maxLife);
      if (r.life <= 0) empRings.splice(i, 1);
    }

    score = Math.max(score, Math.floor(elapsed * 2) + kills * 15);
    a.setStats(score, 'Nível / HP', `Nv.${p.level} • ♥${Math.ceil(p.hp)}`);
  }

  function draw(c) {
    c.fillStyle = '#070611';
    c.fillRect(0, 0, W, H);

    // Grade da arena com parallax da câmera
    const grid = 48;
    const ox = -(cam.x % grid);
    const oy = -(cam.y % grid);
    c.strokeStyle = 'rgba(40, 36, 77, 0.35)';
    c.lineWidth = 1;
    for (let x = ox; x < W; x += grid) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = oy; y < H; y += grid) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }

    // Borda do mundo
    c.strokeStyle = '#ff3d81'; c.lineWidth = 3;
    c.strokeRect(-cam.x, -cam.y, WORLD_W, WORLD_H);

    // EMP Rings
    for (const r of empRings) {
      c.save();
      c.globalAlpha = Math.max(0, r.life / r.maxLife);
      c.strokeStyle = '#ffd166'; c.lineWidth = 4;
      c.beginPath(); c.arc(r.x - cam.x, r.y - cam.y, r.r, 0, Math.PI * 2); c.stroke();
      c.restore();
    }

    // Gemas XP
    for (const g of gems) {
      const sx = g.x - cam.x, sy = g.y - cam.y;
      if (sx < -12 || sx > W + 12 || sy < -12 || sy > H + 12) continue;
      c.fillStyle = g.big ? '#ffd166' : '#39ff9c';
      c.fillRect(sx - 4, sy - 4, g.big ? 10 : 7, g.big ? 10 : 7);
    }

    // Inimigos
    for (const e of enemies) {
      const sx = e.x - cam.x, sy = e.y - cam.y;
      if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
      c.fillStyle = e.color;
      c.beginPath(); c.arc(sx, sy, e.r, 0, Math.PI * 2); c.fill();
      if (e.boss) {
        c.strokeStyle = '#ff3d81'; c.lineWidth = 2.5; c.stroke();
      }
    }

    // Projéteis
    c.fillStyle = '#00e5ff';
    for (const b of bullets) c.fillRect(b.x - cam.x - 3, b.y - cam.y - 3, 6, 6);

    // Orbes orbitais
    const px = p.x - cam.x, py = p.y - cam.y;
    for (let o = 0; o < p.orbs; o++) {
      const ang = p.orbAngle + (o * Math.PI * 2) / p.orbs;
      c.save();
      c.shadowColor = '#39ff9c'; c.shadowBlur = 12;
      c.fillStyle = '#39ff9c';
      c.beginPath(); c.arc(px + Math.cos(ang) * 54, py + Math.sin(ang) * 54, 7, 0, Math.PI * 2); c.fill();
      c.restore();
    }

    // Jogador
    if (p.invuln <= 0 || Math.floor(p.invuln * 16) % 2 === 0) {
      c.save();
      c.shadowColor = '#00e5ff'; c.shadowBlur = 16;
      c.fillStyle = '#00e5ff';
      c.beginPath(); c.arc(px, py, p.r, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#090814';
      c.beginPath(); c.arc(px, py, 6, 0, Math.PI * 2); c.fill();
      c.restore();
    }

    // Barra de XP no topo do canvas
    c.fillStyle = 'rgba(15, 13, 32, 0.85)';
    c.fillRect(0, 0, W, 8);
    c.fillStyle = '#39ff9c';
    c.fillRect(0, 0, W * Math.min(1, p.xp / p.nextXp), 8);

    // Joystick virtual desenhado quando arrastando
    if (joy.active) {
      c.strokeStyle = 'rgba(0, 229, 255, 0.45)'; c.lineWidth = 2;
      c.beginPath(); c.arc(joy.ox, joy.oy, 36, 0, Math.PI * 2); c.stroke();
      const dx = joy.cx - joy.ox, dy = joy.cy - joy.oy;
      const d = Math.min(34, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);
      c.fillStyle = 'rgba(0, 229, 255, 0.75)';
      c.beginPath(); c.arc(joy.ox + Math.cos(ang) * d, joy.oy + Math.sin(ang) * d, 14, 0, Math.PI * 2); c.fill();
    }

    // Modal de escolha de Upgrade (Level Up!)
    if (choosing) {
      c.fillStyle = 'rgba(9, 8, 20, 0.84)';
      c.fillRect(0, 0, W, H);
      c.fillStyle = '#ffd166';
      c.font = 'bold 20px Space Grotesk, sans-serif';
      c.textAlign = 'center';
      c.fillText(`NÍVEL ${p.level} — ESCOLHA UM UPGRADE (1, 2 ou 3)`, W / 2, 118);

      choices.forEach((ch, i) => {
        const r = choiceRects[i];
        c.fillStyle = '#141229';
        c.strokeStyle = ch.color;
        c.lineWidth = 2;
        c.fillRect(r.x, r.y, r.w, r.h);
        c.strokeRect(r.x, r.y, r.w, r.h);

        c.fillStyle = ch.color;
        c.font = 'bold 12px JetBrains Mono, monospace';
        c.fillText(`[${i + 1}]`, r.x + r.w / 2, r.y + 30);

        c.fillStyle = '#f4f3ff';
        c.font = 'bold 15px Space Grotesk, sans-serif';
        c.fillText(ch.title, r.x + r.w / 2, r.y + 72);

        c.fillStyle = '#a6a1c8';
        c.font = '12px Plus Jakarta Sans, sans-serif';
        c.fillText(ch.desc, r.x + r.w / 2, r.y + 108);
      });
    }
  }

  return {
    kicker: 'KERNEL SURVIVOR • ARENA ROGUELIKE',
    title: 'Kernel Survivor',
    desc: 'Sobreviva às hordas com tiro automático, colete gemas de XP e combine upgrades de Overclock, Orbes e EMP.',
    hint: 'Teclado: WASD / Setas (1/2/3 no Level Up) • Celular: arraste em qualquer ponto da tela',
    touchLayout: 'canvas',
    reset, update, draw,
    onPointerDown(x, y) {
      if (choosing) {
        choiceRects.forEach((r, i) => {
          if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) pickUpgrade(i);
        });
        return;
      }
      joy = { active: true, ox: x, oy: y, cx: x, cy: y };
    },
    onPointerMove(x, y, _dx, _dy, down) {
      if (down && joy.active) { joy.cx = x; joy.cy = y; }
    },
    onPointerUp() { joy.active = false; },
    onKeyDown(e) {
      if (!choosing) return;
      if (e.key === '1') pickUpgrade(0);
      else if (e.key === '2') pickUpgrade(1);
      else if (e.key === '3') pickUpgrade(2);
    }
  };
});