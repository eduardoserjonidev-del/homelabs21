window.S21Arcade.register('boss', (api) => {
  const { W, H, Keys, Sound, FX } = api;

  let p, boss, pBullets, eBullets, beams, minions, pickups, trails;
  let score, bossTier, joy, time;

  function spawnBoss(tier) {
    const maxHp = 420 + (tier - 1) * 220;
    boss = {
      x: W / 2, y: 112, r: 34, hp: maxHp, maxHp,
      angle: 0, phase: 1, atkCd: 0.9, beamCd: 4.5, minionCd: 6.0, hitFlash: 0, moveT: 0
    };
    api.showToast(`CHEFÃO CORE MK.${tier} DETECTADO!`);
  }

  function doDash() {
    if (p.dashCd > 0) return;
    let dx = (Keys.ArrowRight || Keys.d ? 1 : 0) - (Keys.ArrowLeft || Keys.a ? 1 : 0);
    let dy = (Keys.ArrowDown || Keys.s ? 1 : 0) - (Keys.ArrowUp || Keys.w ? 1 : 0);
    if (joy.active) {
      dx = joy.cx - joy.ox; dy = joy.cy - joy.oy;
    }
    const len = Math.hypot(dx, dy);
    if (len < 0.01) { dx = 0; dy = -1; } else { dx /= len; dy /= len; }
    p.dashVx = dx * 680;
    p.dashVy = dy * 680;
    p.dashTime = 0.16;
    p.invuln = Math.max(p.invuln, 0.24);
    p.dashCd = 0.95;
    Sound.dash();
  }

  function reset() {
    p = { x: W / 2, y: H - 72, r: 12, hp: 5, maxHp: 5, speed: 245, fireCd: 0, invuln: 0, dashCd: 0, dashTime: 0, dashVx: 0, dashVy: 0 };
    pBullets = []; eBullets = []; beams = []; minions = []; pickups = []; trails = [];
    score = 0; bossTier = 1; time = 0;
    joy = { active: false, ox: 0, oy: 0, cx: 0, cy: 0 };
    spawnBoss(1);
    api.setToolbar([{ label: '⚡ Dash Invulnerável (Espaço/Shift)', active: true, onClick: doDash }]);
  }

  function hurtPlayer(a) {
    if (p.invuln > 0) return;
    p.hp--;
    p.invuln = 1.25;
    FX.burst(p.x, p.y, '#ff3d81', 20, 200);
    FX.addShake(8);
    Sound.hurt();
    if (p.hp <= 0) {
      Sound.gameover();
      a.gameOver(score, `Derrotado pelo Core Mk.${bossTier}.`);
    }
  }

  function update(dt, a) {
    time += dt;
    if (p.invuln > 0) p.invuln -= dt;
    if (p.dashCd > 0) p.dashCd -= dt;

    // Movimento ou Dash
    if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.x += p.dashVx * dt;
      p.y += p.dashVy * dt;
      trails.push({ x: p.x, y: p.y, life: 0.22 });
    } else {
      let mx = (Keys.ArrowRight || Keys.d ? 1 : 0) - (Keys.ArrowLeft || Keys.a ? 1 : 0);
      let my = (Keys.ArrowDown || Keys.s ? 1 : 0) - (Keys.ArrowUp || Keys.w ? 1 : 0);
      if (joy.active) {
        const jx = joy.cx - joy.ox, jy = joy.cy - joy.oy, jl = Math.hypot(jx, jy);
        if (jl > 6) { mx = jx / jl; my = jy / jl; }
      }
      const ml = Math.hypot(mx, my);
      if (ml > 0) { p.x += (mx / ml) * p.speed * dt; p.y += (my / ml) * p.speed * dt; }
    }
    p.x = Math.max(18, Math.min(W - 18, p.x));
    p.y = Math.max(18, Math.min(H - 18, p.y));

    // Auto-fogo inteligente (mira no minion mais próximo ou no Boss)
    p.fireCd -= dt;
    if (p.fireCd <= 0) {
      p.fireCd = 0.13;
      const target = minions[0] || boss;
      const ang = Math.atan2(target.y - p.y, target.x - p.x);
      pBullets.push({ x: p.x, y: p.y, vx: Math.cos(ang) * 560, vy: Math.sin(ang) * 560 });
      Sound.laser();
    }

    // Atualiza Boss e fases
    boss.moveT += dt;
    boss.angle += dt * (1.2 + boss.phase * 0.7);
    if (boss.hitFlash > 0) boss.hitFlash -= dt;
    boss.x = W / 2 + Math.sin(boss.moveT * (0.7 + boss.phase * 0.2)) * 185;
    boss.y = 104 + Math.cos(boss.moveT * 1.1) * 26;

    const hpPct = boss.hp / boss.maxHp;
    boss.phase = hpPct < 0.35 ? 3 : hpPct < 0.7 ? 2 : 1;

    // Padrões de projéteis
    boss.atkCd -= dt;
    if (boss.atkCd <= 0) {
      const spd = 155 + bossTier * 18 + boss.phase * 16;
      if (boss.phase === 1) {
        // Espiral de 6 braços
        for (let k = 0; k < 6; k++) {
          const ang = boss.angle + (k * Math.PI * 2) / 6;
          eBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, color: '#ff3d81' });
        }
        boss.atkCd = Math.max(0.32, 0.56 - bossTier * 0.04);
      } else if (boss.phase === 2) {
        // Anel + rajada mirando no jogador
        for (let k = 0; k < 10; k++) {
          const ang = boss.angle + (k * Math.PI * 2) / 10;
          eBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, color: '#a855f7' });
        }
        const aim = Math.atan2(p.y - boss.y, p.x - boss.x);
        for (const off of [-0.18, 0, 0.18]) {
          eBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(aim + off) * (spd + 60), vy: Math.sin(aim + off) * (spd + 60), color: '#ffd166' });
        }
        boss.atkCd = Math.max(0.45, 0.78 - bossTier * 0.04);
      } else {
        // Fase 3: espiral dupla rápida
        for (let k = 0; k < 8; k++) {
          const ang = boss.angle * 1.4 + (k * Math.PI * 2) / 8;
          eBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(ang) * (spd + 25), vy: Math.sin(ang) * (spd + 25), color: '#ff2455' });
        }
        boss.atkCd = Math.max(0.24, 0.42 - bossTier * 0.03);
      }
    }

    // Laser varredor com aviso prévio (Fase 2+)
    if (boss.phase >= 2) {
      boss.beamCd -= dt;
      if (boss.beamCd <= 0) {
        const aim = Math.atan2(p.y - boss.y, p.x - boss.x);
        beams.push({ ang: aim, warn: 0.72, fire: 0.42 });
        boss.beamCd = boss.phase === 3 ? 3.2 : 4.4;
      }
    }

    // Minion de cura (Fase 3)
    if (boss.phase === 3) {
      boss.minionCd -= dt;
      if (boss.minionCd <= 0 && minions.length < 2) {
        minions.push({ x: boss.x + (Math.random() > 0.5 ? 80 : -80), y: boss.y + 30, hp: 50, r: 13 });
        boss.minionCd = 7.5;
      }
    }

    // Tiros do jogador
    for (let i = pBullets.length - 1; i >= 0; i--) {
      const b = pBullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < -10 || b.x > W + 10 || b.y < -10 || b.y > H + 10) { pBullets.splice(i, 1); continue; }

      let hit = false;
      for (let m = minions.length - 1; m >= 0; m--) {
        const mn = minions[m];
        if (Math.hypot(b.x - mn.x, b.y - mn.y) < mn.r + 5) {
          mn.hp -= 12; pBullets.splice(i, 1); hit = true;
          if (mn.hp <= 0) {
            score += 80;
            pickups.push({ x: mn.x, y: mn.y, ttl: 8 });
            FX.burst(mn.x, mn.y, '#39ff9c', 14, 150);
            Sound.explode();
            minions.splice(m, 1);
          }
          break;
        }
      }
      if (hit) continue;

      if (Math.hypot(b.x - boss.x, b.y - boss.y) < boss.r + 5) {
        boss.hp -= 10;
        boss.hitFlash = 0.06;
        score += 3;
        FX.burst(b.x, b.y, '#00e5ff', 3, 80);
        pBullets.splice(i, 1);
        if (boss.hp <= 0) {
          score += 500 * bossTier;
          FX.burst(boss.x, boss.y, '#ffd166', 40, 260);
          FX.addShake(11);
          Sound.levelup();
          eBullets = []; beams = []; minions = [];
          p.hp = Math.min(p.maxHp, p.hp + 1);
          bossTier++;
          spawnBoss(bossTier);
          break;
        }
      }
    }

    // Minions perseguem devagar
    for (const mn of minions) {
      const ang = Math.atan2(p.y - mn.y, p.x - mn.x);
      mn.x += Math.cos(ang) * 75 * dt;
      mn.y += Math.sin(ang) * 75 * dt;
      if (Math.hypot(mn.x - p.x, mn.y - p.y) < mn.r + 6) hurtPlayer(a);
    }

    // Pickups de HP
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i];
      pk.ttl -= dt;
      if (pk.ttl <= 0) { pickups.splice(i, 1); continue; }
      if (Math.hypot(pk.x - p.x, pk.y - p.y) < 20) {
        p.hp = Math.min(p.maxHp, p.hp + 1);
        score += 40;
        Sound.bonus();
        a.showToast('+1 HP reparado!');
        pickups.splice(i, 1);
      }
    }

    // Projéteis inimigos (hitbox justa de 5px no núcleo do jogador)
    for (let i = eBullets.length - 1; i >= 0; i--) {
      const eb = eBullets[i];
      eb.x += eb.vx * dt; eb.y += eb.vy * dt;
      if (eb.x < -15 || eb.x > W + 15 || eb.y < -15 || eb.y > H + 15) { eBullets.splice(i, 1); continue; }
      if (Math.hypot(eb.x - p.x, eb.y - p.y) < 10) {
        eBullets.splice(i, 1);
        hurtPlayer(a);
        if (p.hp <= 0) return;
      }
    }

    // Lasers com aviso prévio
    for (let i = beams.length - 1; i >= 0; i--) {
      const bm = beams[i];
      if (bm.warn > 0) {
        bm.warn -= dt;
        if (bm.warn <= 0) { Sound.plasma(); FX.addShake(4); }
      } else {
        bm.fire -= dt;
        // Distância ponto-reta do jogador ao raio
        const dx = Math.cos(bm.ang), dy = Math.sin(bm.ang);
        const px = p.x - boss.x, py = p.y - boss.y;
        const proj = px * dx + py * dy;
        const perp = Math.abs(px * -dy + py * dx);
        if (proj > 0 && perp < 14) {
          hurtPlayer(a);
          if (p.hp <= 0) return;
        }
        if (bm.fire <= 0) beams.splice(i, 1);
      }
    }

    for (let i = trails.length - 1; i >= 0; i--) { trails[i].life -= dt; if (trails[i].life <= 0) trails.splice(i, 1); }

    a.setStats(score, `Mk.${bossTier} F${boss.phase} / HP`, `${'♥'.repeat(p.hp)}`);
  }

  function draw(c) {
    c.fillStyle = '#070611'; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(40, 36, 77, 0.28)'; c.lineWidth = 1;
    for (let x = 0; x < W; x += 45) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y < H; y += 45) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }

    // Barra de vida do Chefão no topo
    c.fillStyle = '#141229'; c.fillRect(140, 14, 440, 12);
    c.fillStyle = boss.phase === 3 ? '#ff2455' : boss.phase === 2 ? '#a855f7' : '#ff3d81';
    c.fillRect(140, 14, 440 * Math.max(0, boss.hp / boss.maxHp), 12);
    c.strokeStyle = '#433c80'; c.strokeRect(140, 14, 440, 12);

    // Lasers
    for (const bm of beams) {
      const ex = boss.x + Math.cos(bm.ang) * 900;
      const ey = boss.y + Math.sin(bm.ang) * 900;
      c.save();
      if (bm.warn > 0) {
        c.strokeStyle = 'rgba(255, 209, 102, 0.55)'; c.lineWidth = 2; c.setLineDash([8, 8]);
      } else {
        c.strokeStyle = '#ff3d81'; c.lineWidth = 18; c.shadowColor = '#ff3d81'; c.shadowBlur = 18;
      }
      c.beginPath(); c.moveTo(boss.x, boss.y); c.lineTo(ex, ey); c.stroke();
      c.restore();
    }

    // Boss geométrico giratório
    c.save();
    c.translate(boss.x, boss.y);
    c.rotate(boss.angle);
    c.fillStyle = boss.hitFlash > 0 ? '#ffffff' : '#1b1836';
    c.strokeStyle = boss.phase === 3 ? '#ffd166' : '#ff3d81';
    c.lineWidth = 3;
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI * 2) / 6;
      const x = Math.cos(ang) * boss.r, y = Math.sin(ang) * boss.r;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#00e5ff';
    c.beginPath(); c.arc(0, 0, 11, 0, Math.PI * 2); c.fill();
    c.restore();

    // Minions & Pickups
    for (const mn of minions) {
      c.fillStyle = '#39ff9c';
      c.beginPath(); c.arc(mn.x, mn.y, mn.r, 0, Math.PI * 2); c.fill();
    }
    for (const pk of pickups) {
      c.fillStyle = '#39ff9c'; c.fillRect(pk.x - 8, pk.y - 8, 16, 16);
      c.fillStyle = '#090814'; c.font = 'bold 11px monospace'; c.textAlign = 'center';
      c.fillText('+', pk.x, pk.y + 4);
    }

    // Tiros
    c.fillStyle = '#00e5ff';
    for (const b of pBullets) c.fillRect(b.x - 2.5, b.y - 2.5, 5, 5);
    for (const eb of eBullets) {
      c.fillStyle = eb.color;
      c.beginPath(); c.arc(eb.x, eb.y, 5, 0, Math.PI * 2); c.fill();
    }

    // Rastro do Dash
    for (const tr of trails) {
      c.fillStyle = `rgba(0, 229, 255, ${tr.life * 2.5})`;
      c.beginPath(); c.arc(tr.x, tr.y, p.r, 0, Math.PI * 2); c.fill();
    }

    // Jogador + núcleo preciso de 5px
    if (p.invuln <= 0 || Math.floor(p.invuln * 18) % 2 === 0) {
      c.save();
      c.strokeStyle = p.dashCd <= 0 ? '#00e5ff' : '#433c80'; c.lineWidth = 2.5;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#39ff9c';
      c.beginPath(); c.arc(p.x, p.y, 4.5, 0, Math.PI * 2); c.fill();
      c.restore();
    }

    if (joy.active) {
      c.strokeStyle = 'rgba(0, 229, 255, 0.45)'; c.lineWidth = 2;
      c.beginPath(); c.arc(joy.ox, joy.oy, 34, 0, Math.PI * 2); c.stroke();
    }
  }

  return {
    kicker: 'CORE BOSS RUSH • BULLET HELL',
    title: 'Core Boss Rush',
    desc: 'Desvie de espirais e lasers usando Dash invulnerável (i-Frames) enquanto seu tiro automático destrói o chefão em 3 fases.',
    hint: 'Teclado: WASD/Setas movem • Espaço/Shift dá Dash • Celular: arraste para mover + botão Dash',
    touchLayout: 'boss',
    reset, update, draw,
    onKeyDown(e) { if (e.code === 'Space' || e.key === 'Shift') doDash(); },
    onTouchAction(act) { if (act === 'dash') doDash(); },
    onPointerDown(x, y) { joy = { active: true, ox: x, oy: y, cx: x, cy: y }; },
    onPointerMove(x, y, _dx, _dy, down) { if (down && joy.active) { joy.cx = x; joy.cy = y; } },
    onPointerUp() { joy.active = false; }
  };
});
