window.S21Arcade.register('flappy', (api) => {
  const { W, H, Sound, FX } = api;
  const PX = 185;
  const FLOOR_Y = 418;
  const GRAVITY = 1080;
  const FLAP_VY = -345;

  let py = H / 2;
  let vy = 0;
  let gates = [];
  let trail = [];
  let score = 0;
  let passed = 0;
  let scrollX = 0;
  let time = 0;

  function spawnGate(x) {
    const gapH = Math.max(106, 138 - passed * 0.9);
    const margin = 58;
    const baseY = margin + gapH / 2 + Math.random() * (FLOOR_Y - margin * 2 - gapH);
    const moving = passed >= 10 && Math.random() < 0.45;
    const hasToken = (passed + gates.length) % 3 === 2;
    gates.push({
      x,
      baseY,
      gapY: baseY,
      gapH,
      w: 58,
      scored: false,
      phase: Math.random() * Math.PI * 2,
      amp: moving ? 24 : 0,
      token: hasToken
    });
  }

  function flap() {
    vy = FLAP_VY;
    FX.burst(PX - 12, py, '#00e5ff', 7, 110);
    Sound.jump();
  }

  function reset() {
    py = H * 0.44;
    vy = -120;
    gates = [];
    trail = [];
    score = 0;
    passed = 0;
    scrollX = 0;
    time = 0;
    for (let i = 0; i < 4; i++) {
      spawnGate(430 + i * 245);
    }
    api.setToolbar([]);
  }

  function crash(a) {
    FX.burst(PX, py, '#ff3d81', 28, 240);
    FX.addShake(10);
    Sound.gameover();
    a.gameOver(score);
  }

  function update(dt, a) {
    time += dt;
    const speed = Math.min(295, 205 + passed * 2.4);
    scrollX += speed * dt;

    vy += GRAVITY * dt;
    py += vy * dt;

    trail.push({ x: PX, y: py, ttl: 0.28 });
    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].x -= speed * dt;
      trail[i].ttl -= dt;
      if (trail[i].ttl <= 0) trail.splice(i, 1);
    }

    if (py - 12 < 0) {
      py = 12;
      vy = 0;
    }
    if (py + 12 >= FLOOR_Y) {
      py = FLOOR_Y - 12;
      crash(a);
      return;
    }

    for (const g of gates) {
      g.x -= speed * dt;
      if (g.amp > 0) {
        g.gapY = g.baseY + Math.sin(time * 2.6 + g.phase) * g.amp;
      }

      const halfW = g.w / 2;
      const topBottom = g.gapY - g.gapH / 2;
      const botTop = g.gapY + g.gapH / 2;

      if (PX + 11 > g.x - halfW && PX - 11 < g.x + halfW) {
        if (py - 11 < topBottom || py + 11 > botTop) {
          crash(a);
          return;
        }
      }

      if (g.token && Math.hypot(PX - g.x, py - g.gapY) < 22) {
        g.token = false;
        score += 25;
        FX.burst(g.x, g.gapY, '#ffd166', 14, 160);
        Sound.bonus();
      }

      if (!g.scored && g.x + halfW < PX) {
        g.scored = true;
        passed++;
        score += 10;
        Sound.eat();
      }
    }

    if (gates.length && gates[0].x < -70) {
      gates.shift();
      const lastX = gates[gates.length - 1].x;
      spawnGate(lastX + 245);
    }

    a.setStats(score, 'Firewalls', `${passed} pacotes`);
  }

  function draw(c) {
    c.fillStyle = '#070611';
    c.fillRect(0, 0, W, H);

    // Skyline parallax
    c.fillStyle = '#0d0b21';
    for (let i = 0; i < 12; i++) {
      const bx = ((i * 95 - scrollX * 0.25) % (W + 95) + (W + 95)) % (W + 95) - 95;
      const bh = 90 + ((i * 53) % 140);
      c.fillRect(bx, FLOOR_Y - bh, 72, bh);
    }

    // Barreiras Firewall
    for (const g of gates) {
      const halfW = g.w / 2;
      const topH = Math.max(0, g.gapY - g.gapH / 2);
      const botY = g.gapY + g.gapH / 2;
      const botH = Math.max(0, FLOOR_Y - botY);

      c.fillStyle = '#181130';
      c.strokeStyle = '#ff3d81';
      c.lineWidth = 2;
      c.fillRect(g.x - halfW, 0, g.w, topH);
      c.strokeRect(g.x - halfW, 0, g.w, topH);
      c.fillRect(g.x - halfW, botY, g.w, botH);
      c.strokeRect(g.x - halfW, botY, g.w, botH);

      // Pontas energizadas
      c.fillStyle = '#ff3d81';
      c.fillRect(g.x - halfW - 3, topH - 8, g.w + 6, 8);
      c.fillRect(g.x - halfW - 3, botY, g.w + 6, 8);

      if (g.token) {
        c.save();
        c.shadowColor = '#ffd166';
        c.shadowBlur = 12;
        c.fillStyle = '#ffd166';
        c.beginPath();
        c.arc(g.x, g.gapY, 8, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    }

    // Piso databus
    c.fillStyle = '#120f29';
    c.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
    c.strokeStyle = '#00e5ff';
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, FLOOR_Y); c.lineTo(W, FLOOR_Y); c.stroke();

    // Rastro
    for (const tr of trail) {
      c.fillStyle = `rgba(0, 229, 255, ${tr.ttl * 1.6})`;
      c.beginPath();
      c.arc(tr.x, tr.y, 6 * (tr.ttl / 0.28), 0, Math.PI * 2);
      c.fill();
    }

    // Pacote jogador
    c.save();
    c.translate(PX, py);
    c.rotate(Math.max(-0.45, Math.min(0.65, vy / 520)));
    c.shadowColor = '#00e5ff';
    c.shadowBlur = 14;
    c.fillStyle = '#00e5ff';
    c.beginPath();
    c.moveTo(16, 0);
    c.lineTo(-10, -11);
    c.lineTo(-6, 0);
    c.lineTo(-10, 11);
    c.closePath();
    c.fill();
    c.restore();
  }

  return {
    kicker: 'FLAPPY PACKET • EULER',
    title: 'Flappy Packet',
    desc: 'Atravesse as brechas de firewall (+10) e colete tokens prioritários (+25).',
    hint: 'Clique/Toque na tela ou pressione Espaço / ↑ / W para impulsionar',
    touchLayout: 'canvas',
    reset, update, draw,
    onPointerDown() { flap(); },
    onKeyDown(e) {
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'arrowup' || k === 'w') {
        e.preventDefault();
        flap();
      }
    }
  };
});
