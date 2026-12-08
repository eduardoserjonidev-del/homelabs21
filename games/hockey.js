window.S21Arcade.register('hockey', (api) => {
  const { W, H, Sound, FX } = api;
  const LEFT = 36;
  const RIGHT = W - 36;
  const TOP = 26;
  const BOTTOM = H - 26;
  const GOAL_TOP = 152;
  const GOAL_BOT = 298;
  const keys = {};

  let player = null;
  let ai = null;
  let puck = null;
  let pGoals = 0;
  let aiGoals = 0;
  let stage = 1;
  let score = 0;
  let freezeTimer = 0;

  function onKeyUp(e) { keys[e.code] = false; }
  window.addEventListener('keyup', onKeyUp);

  function servePuck(dir = 1) {
    const ang = (Math.random() - 0.5) * 0.9;
    const spd = 250 + stage * 20;
    puck = {
      x: W / 2,
      y: H / 2,
      vx: Math.cos(ang) * spd * dir,
      vy: Math.sin(ang) * spd,
      r: 14
    };
    freezeTimer = 0.45;
  }

  function reset() {
    player = { x: 115, y: H / 2, tx: 115, ty: H / 2, vx: 0, vy: 0, r: 24 };
    ai = { x: W - 115, y: H / 2, vx: 0, vy: 0, r: 24 };
    pGoals = 0;
    aiGoals = 0;
    stage = 1;
    score = 0;
    servePuck(1);
    api.setToolbar([]);
  }

  function collideMallet(m, dt) {
    const dx = puck.x - m.x;
    const dy = puck.y - m.y;
    const dist = Math.hypot(dx, dy);
    const minD = puck.r + m.r;
    if (dist < minD && dist > 0.001) {
      const nx = dx / dist;
      const ny = dy / dist;
      puck.x = m.x + nx * (minD + 1);
      puck.y = m.y + ny * (minD + 1);

      const rvx = puck.vx - m.vx;
      const rvy = puck.vy - m.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal < 0) {
        const rest = 0.92;
        puck.vx -= (1 + rest) * velAlongNormal * nx;
        puck.vy -= (1 + rest) * velAlongNormal * ny;
      }
      puck.vx += m.vx * 0.42;
      puck.vy += m.vy * 0.42;

      const spd = Math.hypot(puck.vx, puck.vy);
      const minSpd = 260;
      const maxSpd = 840;
      if (spd < minSpd) {
        puck.vx = nx * minSpd;
        puck.vy = ny * minSpd;
      } else if (spd > maxSpd) {
        puck.vx = (puck.vx / spd) * maxSpd;
        puck.vy = (puck.vy / spd) * maxSpd;
      }
      FX.burst(puck.x - nx * puck.r, puck.y - ny * puck.r, '#ffd166', 10, 150);
      Sound.hit();
    }
  }

  function update(dt, a) {
    const prevPx = player.x;
    const prevPy = player.y;
    const kSpd = 460;
    if (keys.ArrowUp || keys.KeyW) player.ty -= kSpd * dt;
    if (keys.ArrowDown || keys.KeyS) player.ty += kSpd * dt;
    if (keys.ArrowLeft || keys.KeyA) player.tx -= kSpd * dt;
    if (keys.ArrowRight || keys.KeyD) player.tx += kSpd * dt;

    player.tx = Math.max(LEFT + player.r, Math.min(W / 2 - player.r - 4, player.tx));
    player.ty = Math.max(TOP + player.r, Math.min(BOTTOM - player.r, player.ty));
    const lerp = Math.min(1, dt * 26);
    player.x += (player.tx - player.x) * lerp;
    player.y += (player.ty - player.y) * lerp;
    player.vx = (player.x - prevPx) / dt;
    player.vy = (player.y - prevPy) / dt;

    // IA preditiva
    const prevAx = ai.x;
    const prevAy = ai.y;
    const aiMaxSpd = Math.min(540, 270 + stage * 42);
    let targetX = RIGHT - 64;
    let targetY = H / 2;
    if (puck.x > W / 2 - 20) {
      targetX = Math.min(RIGHT - ai.r - 8, Math.max(W / 2 + ai.r + 6, puck.x + 14));
      targetY = puck.y + puck.vy * 0.08;
    } else {
      targetY = Math.max(GOAL_TOP + 12, Math.min(GOAL_BOT - 12, puck.y));
    }
    targetY = Math.max(TOP + ai.r, Math.min(BOTTOM - ai.r, targetY));
    const adx = targetX - ai.x;
    const ady = targetY - ai.y;
    const adist = Math.hypot(adx, ady);
    if (adist > 1) {
      const step = Math.min(adist, aiMaxSpd * dt);
      ai.x += (adx / adist) * step;
      ai.y += (ady / adist) * step;
    }
    ai.vx = (ai.x - prevAx) / dt;
    ai.vy = (ai.y - prevAy) / dt;

    if (freezeTimer > 0) {
      freezeTimer -= dt;
    } else {
      puck.x += puck.vx * dt;
      puck.y += puck.vy * dt;
      const damp = Math.pow(0.994, dt * 60);
      puck.vx *= damp;
      puck.vy *= damp;
    }

    if (puck.y - puck.r < TOP) { puck.y = TOP + puck.r; puck.vy = Math.abs(puck.vy); Sound.place(); }
    if (puck.y + puck.r > BOTTOM) { puck.y = BOTTOM - puck.r; puck.vy = -Math.abs(puck.vy); Sound.place(); }

    const inGoalBand = puck.y > GOAL_TOP && puck.y < GOAL_BOT;
    if (!inGoalBand) {
      if (puck.x - puck.r < LEFT) { puck.x = LEFT + puck.r; puck.vx = Math.abs(puck.vx); Sound.place(); }
      if (puck.x + puck.r > RIGHT) { puck.x = RIGHT - puck.r; puck.vx = -Math.abs(puck.vx); Sound.place(); }
    } else {
      if (puck.x + puck.r < LEFT - 6) {
        aiGoals++;
        FX.burst(LEFT + 10, puck.y, '#ff3d81', 26, 230);
        FX.addShake(9);
        Sound.hurt();
        if (aiGoals >= 5) {
          Sound.gameover();
          a.gameOver(score);
          return;
        }
        servePuck(1);
      } else if (puck.x - puck.r > RIGHT + 6) {
        pGoals++;
        score += 100 + stage * 25;
        FX.burst(RIGHT - 10, puck.y, '#00e5ff', 28, 240);
        FX.addShake(6);
        Sound.bonus();
        if (pGoals >= 5) {
          stage++;
          pGoals = 0;
          aiGoals = 0;
          score += 250;
          Sound.levelup();
        }
        servePuck(-1);
      }
    }

    collideMallet(player, dt);
    collideMallet(ai, dt);

    a.setStats(score, `Arena ${stage}`, `${pGoals} × ${aiGoals} (até 5)`);
  }

  function draw(c) {
    c.fillStyle = '#070611';
    c.fillRect(0, 0, W, H);

    // Mesa neon
    c.fillStyle = '#0b091d';
    c.fillRect(LEFT, TOP, RIGHT - LEFT, BOTTOM - TOP);

    c.strokeStyle = 'rgba(0, 229, 255, 0.25)';
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(W / 2, TOP); c.lineTo(W / 2, BOTTOM); c.stroke();
    c.beginPath(); c.arc(W / 2, H / 2, 56, 0, Math.PI * 2); c.stroke();

    // Bordas da mesa e gols
    c.strokeStyle = '#3b3570';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(LEFT, GOAL_TOP); c.lineTo(LEFT, TOP); c.lineTo(RIGHT, TOP); c.lineTo(RIGHT, GOAL_TOP);
    c.moveTo(LEFT, GOAL_BOT); c.lineTo(LEFT, BOTTOM); c.lineTo(RIGHT, BOTTOM); c.lineTo(RIGHT, GOAL_BOT);
    c.stroke();

    c.strokeStyle = '#00e5ff'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(LEFT, GOAL_TOP); c.lineTo(LEFT, GOAL_BOT); c.stroke();
    c.strokeStyle = '#ff3d81';
    c.beginPath(); c.moveTo(RIGHT, GOAL_TOP); c.lineTo(RIGHT, GOAL_BOT); c.stroke();

    // Taco Jogador
    c.save();
    c.shadowColor = '#00e5ff'; c.shadowBlur = 14;
    c.fillStyle = '#00e5ff';
    c.beginPath(); c.arc(player.x, player.y, player.r, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#070611';
    c.beginPath(); c.arc(player.x, player.y, player.r * 0.45, 0, Math.PI * 2); c.fill();
    c.restore();

    // Taco IA
    c.save();
    c.shadowColor = '#ff3d81'; c.shadowBlur = 14;
    c.fillStyle = '#ff3d81';
    c.beginPath(); c.arc(ai.x, ai.y, ai.r, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#070611';
    c.beginPath(); c.arc(ai.x, ai.y, ai.r * 0.45, 0, Math.PI * 2); c.fill();
    c.restore();

    // Disco
    c.save();
    c.shadowColor = '#ffd166'; c.shadowBlur = 16;
    c.fillStyle = '#ffd166';
    c.beginPath(); c.arc(puck.x, puck.y, puck.r, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  return {
    kicker: 'CYBER AIR HOCKEY • 60 FPS',
    title: 'Cyber Air Hockey',
    desc: 'Vença 5 gols por arena usando tacadas anguladas para avançar de nível.',
    hint: 'Mouse/Toque: arraste seu taco ciano • Teclado: WASD ou Setas',
    touchLayout: 'canvas',
    reset, update, draw,
    onPointerDown(x, y) { player.tx = x; player.ty = y; },
    onPointerMove(x, y, _dx, _dy, isDown) {
      if (isDown || x < W * 0.65) { player.tx = x; player.ty = y; }
    },
    onKeyDown(e) { keys[e.code] = true; },
    destroy() { window.removeEventListener('keyup', onKeyUp); }
  };
});
