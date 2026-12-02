window.S21Arcade.register('raycaster', (api) => {
  const { W, H, Keys, Sound, FX } = api;
  const MAP = [
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [1,0,0,0,0,0,2,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,2,0,0,3,3,0,0,1,0,1],
    [1,0,0,1,1,0,0,0,0,3,0,0,0,1,0,1],
    [1,0,0,1,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,2,2,0,0,0,2,0,0,0,1],
    [1,2,2,0,0,0,2,0,0,0,0,2,0,3,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,3,0,1],
    [1,0,3,3,0,0,0,0,3,3,0,0,0,0,0,1],
    [1,0,3,0,0,0,0,0,0,3,0,1,1,0,0,1],
    [1,0,0,0,0,2,0,0,0,0,0,1,0,0,0,1],
    [1,0,0,0,0,2,0,0,0,0,0,0,0,0,0,1],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
  ];
  const MAP_H = MAP.length, MAP_W = MAP[0].length;
  const STRIP = 2, RAYS = Math.floor(W / STRIP);
  const zBuffer = new Float32Array(RAYS);

  const droneTex = document.createElement('canvas');
  droneTex.width = 32; droneTex.height = 32;
  const dctx = droneTex.getContext('2d');
  dctx.fillStyle = '#ff3d81'; dctx.beginPath(); dctx.arc(16, 16, 12, 0, Math.PI * 2); dctx.fill();
  dctx.fillStyle = '#090814'; dctx.beginPath(); dctx.arc(16, 16, 8, 0, Math.PI * 2); dctx.fill();
  dctx.fillStyle = '#00e5ff'; dctx.beginPath(); dctx.arc(16, 16, 4.5, 0, Math.PI * 2); dctx.fill();
  dctx.fillStyle = '#ffd166';
  dctx.fillRect(14, 2, 4, 4); dctx.fillRect(14, 26, 4, 4);
  dctx.fillRect(2, 14, 4, 4); dctx.fillRect(26, 14, 4, 4);

  let p, drones, score, wave, recoil, muzzle, hitMarker, dmgFlash, fireCd, touch;

  function isOpen(x, y) {
    const mx = Math.floor(x), my = Math.floor(y);
    return my >= 0 && my < MAP_H && mx >= 0 && mx < MAP_W && MAP[my][mx] === 0;
  }

  function spawnDrones(count) {
    drones = [];
    let guard = 0;
    while (drones.length < count && guard++ < 300) {
      const x = 1.5 + Math.random() * (MAP_W - 3);
      const y = 1.5 + Math.random() * (MAP_H - 3);
      if (isOpen(x, y) && Math.hypot(x - p.x, y - p.y) >= 3.5) {
        drones.push({ x, y, hp: 2 + Math.floor(wave / 3), speed: 0.85 + wave * 0.12, hurt: 0 });
      }
    }
  }

  function rotate(angle) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const ox = p.dirX;
    p.dirX = p.dirX * cos - p.dirY * sin;
    p.dirY = ox * sin + p.dirY * cos;
    const opx = p.planeX;
    p.planeX = p.planeX * cos - p.planeY * sin;
    p.planeY = opx * sin + p.planeY * cos;
  }

  function reset() {
    p = { x: 2.5, y: 2.5, dirX: 1, dirY: 0, planeX: 0, planeY: 0.66, hp: 100 };
    score = 0; wave = 1; recoil = 0; muzzle = 0; hitMarker = 0; dmgFlash = 0; fireCd = 0;
    touch = { up: false, down: false, left: false, right: false, fire: false };
    spawnDrones(4);
    api.setToolbar([]);
  }

  function shoot() {
    if (fireCd > 0) return;
    fireCd = 0.24; recoil = 1; muzzle = 0.08;
    Sound.shoot();

    let bestIdx = -1, bestDist = Infinity;
    const invDet = 1.0 / (p.planeX * p.dirY - p.dirX * p.planeY);
    const centerCol = Math.floor(RAYS / 2);

    for (let i = 0; i < drones.length; i++) {
      const d = drones[i];
      const sx = d.x - p.x, sy = d.y - p.y;
      const tx = invDet * (p.dirY * sx - p.dirX * sy);
      const ty = invDet * (-p.planeY * sx + p.planeX * sy);
      if (ty <= 0.15) continue;
      const screenX = (W / 2) * (1 + tx / ty);
      const hitRad = Math.max(18, (H / ty) * 0.28);
      if (Math.abs(screenX - W / 2) <= hitRad && ty < zBuffer[centerCol] + 0.15 && ty < bestDist) {
        bestDist = ty; bestIdx = i;
      }
    }

    if (bestIdx !== -1) {
      const t = drones[bestIdx];
      t.hp--; t.hurt = 0.14; hitMarker = 0.18;
      if (t.hp <= 0) {
        score += 50; drones.splice(bestIdx, 1); FX.addShake(4); Sound.explode();
      } else {
        Sound.hit();
      }
    }
  }

  function update(dt, a) {
    const moveSpd = 3.1 * dt, rotSpd = 2.35 * dt;
    if (Keys.ArrowLeft || Keys.a || touch.left) rotate(-rotSpd);
    if (Keys.ArrowRight || Keys.d || touch.right) rotate(rotSpd);

    let step = 0;
    if (Keys.ArrowUp || Keys.w || touch.up) step += moveSpd;
    if (Keys.ArrowDown || Keys.s || touch.down) step -= moveSpd;
    if (step !== 0) {
      const m = step > 0 ? 0.24 : -0.24;
      const nx = p.x + p.dirX * step, ny = p.y + p.dirY * step;
      if (isOpen(nx + p.dirX * m, p.y)) p.x = nx;
      if (isOpen(p.x, ny + p.dirY * m)) p.y = ny;
    }

    if (fireCd > 0) fireCd -= dt;
    if (recoil > 0) recoil = Math.max(0, recoil - dt * 5.5);
    if (muzzle > 0) muzzle = Math.max(0, muzzle - dt);
    if (hitMarker > 0) hitMarker = Math.max(0, hitMarker - dt);
    if (dmgFlash > 0) dmgFlash = Math.max(0, dmgFlash - dt * 2.5);
    if (Keys.Space || Keys[' '] || touch.fire) shoot();

    for (const d of drones) {
      if (d.hurt > 0) d.hurt -= dt;
      const dx = p.x - d.x, dy = p.y - d.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.65) {
        const vx = (dx / dist) * d.speed * dt, vy = (dy / dist) * d.speed * dt;
        if (isOpen(d.x + vx, d.y)) d.x += vx;
        if (isOpen(d.x, d.y + vy)) d.y += vy;
      } else {
        p.hp -= 24 * dt;
        if (dmgFlash <= 0.05) { dmgFlash = 0.45; Sound.hurt(); }
        if (p.hp <= 0) { p.hp = 0; Sound.gameover(); a.gameOver(score); return; }
      }
    }

    if (drones.length === 0) {
      wave++; score += 120; p.hp = Math.min(100, p.hp + 20);
      Sound.levelup();
      a.showToast(`Setor ${wave} • +20% HP!`);
      spawnDrones(3 + wave);
    }
    a.setStats(score, 'Onda / HP', `W${wave} • ${Math.ceil(p.hp)}%`);
  }

  function draw(c) {
    const cg = c.createLinearGradient(0, 0, 0, H / 2);
    cg.addColorStop(0, '#070512'); cg.addColorStop(1, '#141030');
    c.fillStyle = cg; c.fillRect(0, 0, W, H / 2);

    const fg = c.createLinearGradient(0, H / 2, 0, H);
    fg.addColorStop(0, '#100d24'); fg.addColorStop(1, '#06050e');
    c.fillStyle = fg; c.fillRect(0, H / 2, W, H / 2);

    for (let col = 0; col < RAYS; col++) {
      const camX = (2 * col) / RAYS - 1;
      const rx = p.dirX + p.planeX * camX, ry = p.dirY + p.planeY * camX;
      let mx = Math.floor(p.x), my = Math.floor(p.y);
      const ddx = rx === 0 ? 1e30 : Math.abs(1 / rx);
      const ddy = ry === 0 ? 1e30 : Math.abs(1 / ry);
      let sx, sy, sdx, sdy;
      if (rx < 0) { sx = -1; sdx = (p.x - mx) * ddx; } else { sx = 1; sdx = (mx + 1 - p.x) * ddx; }
      if (ry < 0) { sy = -1; sdy = (p.y - my) * ddy; } else { sy = 1; sdy = (my + 1 - p.y) * ddy; }

      let hit = 0, side = 0, steps = 0;
      while (hit === 0 && steps++ < 32) {
        if (sdx < sdy) { sdx += ddx; mx += sx; side = 0; }
        else { sdy += ddy; my += sy; side = 1; }
        hit = (my >= 0 && my < MAP_H && mx >= 0 && mx < MAP_W) ? MAP[my][mx] : 1;
      }

      const dist = Math.max(0.08, side === 0 ? sdx - ddx : sdy - ddy);
      zBuffer[col] = dist;
      const lh = Math.floor(H / dist);
      const y0 = Math.max(0, Math.floor(-lh / 2 + H / 2));
      const y1 = Math.min(H, Math.floor(lh / 2 + H / 2));
      const shade = Math.max(0.16, 1 - dist / 12) * (side === 1 ? 0.72 : 1);
      let r = 0, g = 229, b = 255;
      if (hit === 2) { r = 255; g = 61; b = 129; }
      else if (hit === 3) { r = 148; g = 92; b = 255; }
      c.fillStyle = `rgb(${Math.round(r * shade)},${Math.round(g * shade)},${Math.round(b * shade)})`;
      c.fillRect(col * STRIP, y0, STRIP, y1 - y0);
    }

    const sorted = drones.map((d) => ({ d, ds: (p.x - d.x) ** 2 + (p.y - d.y) ** 2 })).sort((a, b) => b.ds - a.ds);
    const invDet = 1.0 / (p.planeX * p.dirY - p.dirX * p.planeY);
    for (const { d } of sorted) {
      const sx = d.x - p.x, sy = d.y - p.y;
      const tx = invDet * (p.dirY * sx - p.dirX * sy);
      const ty = invDet * (-p.planeY * sx + p.planeX * sy);
      if (ty <= 0.18) continue;
      const scX = Math.floor((W / 2) * (1 + tx / ty));
      const sz = Math.abs(Math.floor((H / ty) * 0.72));
      const dy = Math.floor(H / 2 - sz / 2);
      const x0 = Math.floor(scX - sz / 2), x1 = Math.floor(scX + sz / 2);
      for (let x = Math.max(0, x0); x < Math.min(W, x1); x += STRIP) {
        const col = Math.floor(x / STRIP);
        if (ty < zBuffer[col]) {
          const txu = Math.floor(((x - x0) / sz) * 32);
          c.drawImage(droneTex, txu, 0, 1, 32, x, dy, STRIP, sz);
          if (d.hurt > 0) { c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(x, dy, STRIP, sz); }
        }
      }
    }

    c.strokeStyle = hitMarker > 0 ? '#ff3d81' : '#00e5ff'; c.lineWidth = 2;
    c.beginPath();
    c.moveTo(W / 2 - 9, H / 2); c.lineTo(W / 2 - 3, H / 2);
    c.moveTo(W / 2 + 3, H / 2); c.lineTo(W / 2 + 9, H / 2);
    c.moveTo(W / 2, H / 2 - 9); c.lineTo(W / 2, H / 2 - 3);
    c.moveTo(W / 2, H / 2 + 3); c.lineTo(W / 2, H / 2 + 9);
    c.stroke();

    const gunY = H - 86 + recoil * 18;
    if (muzzle > 0) {
      c.fillStyle = 'rgba(0, 229, 255, 0.75)';
      c.beginPath(); c.arc(W / 2, gunY - 8, 22, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = '#1b1836'; c.strokeStyle = '#00e5ff'; c.lineWidth = 2;
    c.fillRect(W / 2 - 22, gunY, 44, 86); c.strokeRect(W / 2 - 22, gunY, 44, 86);
    c.fillStyle = '#ff3d81'; c.fillRect(W / 2 - 6, gunY + 10, 12, 34);

    const ms = 7;
    c.fillStyle = 'rgba(9, 8, 20, 0.78)';
    c.fillRect(10, 10, MAP_W * ms + 6, MAP_H * ms + 6);
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (MAP[y][x] > 0) {
          c.fillStyle = MAP[y][x] === 2 ? '#ff3d81' : '#3c3673';
          c.fillRect(13 + x * ms, 13 + y * ms, ms - 1, ms - 1);
        }
      }
    }
    c.fillStyle = '#ffd166';
    for (const d of drones) c.fillRect(12 + d.x * ms, 12 + d.y * ms, 4, 4);
    c.fillStyle = '#39ff9c';
    c.fillRect(11 + p.x * ms, 11 + p.y * ms, 5, 5);

    if (dmgFlash > 0) {
      c.fillStyle = `rgba(255, 61, 129, ${Math.min(0.45, dmgFlash)})`;
      c.fillRect(0, 0, W, H);
    }
  }

  return {
    kicker: 'DEMO RAYCASTER 3D • MOTOR DDA',
    title: 'Corredor do Servidor 3D',
    desc: 'Explore o labirinto 3D em tempo real e destrua os drones corrompidos antes que cheguem perto.',
    hint: 'Teclado: W/S anda • A/D ou ←/→ gira • Espaço ou clique atira • Arraste a tela para girar',
    touchLayout: 'fps',
    reset, update, draw,
    onPointerMove(_x, _y, dx, _dy, down) { if (down) rotate(dx * 0.008); },
    onPointerUp(_x, _y, dx, dy) { if (Math.hypot(dx, dy) < 12) shoot(); },
    onTouchHold(act, pressed) { if (act in touch) touch[act] = pressed; }
  };
});
