window.S21Arcade.register('td', (api) => {
  const { W, H, Sound, FX } = api;
  const TILE = 45;
  const COLS = 16; // 16 * 45 = 720
  const ROWS = 10; // 10 * 45 = 450

  // Circuito impresso da placa-mãe até o Núcleo S21+
  const WAYPOINTS = [
    [0, 2], [4, 2], [4, 7], [8, 7], [8, 1], [12, 1], [12, 6], [15, 6]
  ];
  const PATH_PTS = WAYPOINTS.map(([c, r]) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 }));

  // Marca células da trilha (bloqueadas para construção)
  const pathCells = new Set();
  for (let i = 0; i < WAYPOINTS.length - 1; i++) {
    const [c1, r1] = WAYPOINTS[i];
    const [c2, r2] = WAYPOINTS[i + 1];
    const dc = Math.sign(c2 - c1);
    const dr = Math.sign(r2 - r1);
    let c = c1, r = r1;
    while (true) {
      pathCells.add(`${c},${r}`);
      if (c === c2 && r === r2) break;
      c += dc; r += dr;
    }
  }

  const TOWER_DEFS = {
    laser:  { name: 'Laser',  cost: 50,  range: 135, rate: 0.42, dmg: 18, color: '#00e5ff', splash: 0,  slow: 0 },
    cryo:   { name: 'Cryo',   cost: 75,  range: 120, rate: 0.95, dmg: 10, color: '#7cf3ff', splash: 55, slow: 0.48 },
    plasma: { name: 'Plasma', cost: 110, range: 145, rate: 1.25, dmg: 38, color: '#ff3d81', splash: 68, slow: 0 }
  };

  let watts = 150;
  let coreHp = 20;
  let score = 0;
  let wave = 0;
  let waveCountdown = 3.0;
  let spawnQueue = [];
  let spawnTimer = 0;
  let speedMult = 1;
  let selectedType = 'laser';
  let selectedTower = null;
  let towers = [];
  let enemies = [];
  let beams = [];
  let pulses = [];
  let hoverCell = { c: -1, r: -1 };

  function syncToolbar() {
    const items = [
      { label: `[1] Laser (${TOWER_DEFS.laser.cost}W)`, active: selectedType === 'laser' && !selectedTower, onClick: () => { selectedType = 'laser'; selectedTower = null; syncToolbar(); } },
      { label: `[2] Cryo (${TOWER_DEFS.cryo.cost}W)`, active: selectedType === 'cryo' && !selectedTower, onClick: () => { selectedType = 'cryo'; selectedTower = null; syncToolbar(); } },
      { label: `[3] Plasma (${TOWER_DEFS.plasma.cost}W)`, active: selectedType === 'plasma' && !selectedTower, onClick: () => { selectedType = 'plasma'; selectedTower = null; syncToolbar(); } },
      { label: `Vel: ${speedMult}x`, active: speedMult === 2, onClick: () => { speedMult = speedMult === 1 ? 2 : 1; syncToolbar(); } }
    ];

    if (spawnQueue.length === 0 && enemies.length === 0 && waveCountdown > 0.3) {
      items.push({ label: '▶ Próxima Onda (+15W)', variant: 'magenta', onClick: () => { watts += 15; waveCountdown = 0; api.showToast('+15W bônus de onda antecipada!'); } });
    }

    if (selectedTower) {
      const upCost = Math.round(selectedTower.baseCost * (0.75 * selectedTower.level));
      if (selectedTower.level < 3) {
        items.push({
          label: `⬆ Upgrade Nv.${selectedTower.level + 1} (${upCost}W)`,
          active: true,
          onClick: () => upgradeSelected(upCost)
        });
      }
      const sellVal = Math.round(selectedTower.invested * 0.7);
      items.push({
        label: `✕ Vender (+${sellVal}W)`,
        variant: 'magenta',
        onClick: () => sellSelected(sellVal)
      });
    }
    api.setToolbar(items);
  }

  function upgradeSelected(cost) {
    if (!selectedTower || selectedTower.level >= 3) return;
    if (watts < cost) { api.showToast(`Precisa de ${cost}W para upgrade`); return; }
    watts -= cost;
    selectedTower.invested += cost;
    selectedTower.level++;
    selectedTower.dmg = Math.round(selectedTower.dmg * 1.48);
    selectedTower.range += 16;
    selectedTower.rate *= 0.88;
    FX.burst(selectedTower.x, selectedTower.y, '#ffd166', 16, 140);
    Sound.bonus();
    syncToolbar();
  }

  function sellSelected(refund) {
    if (!selectedTower) return;
    watts += refund;
    FX.burst(selectedTower.x, selectedTower.y, '#ff3d81', 12, 120);
    towers = towers.filter((t) => t !== selectedTower);
    selectedTower = null;
    Sound.click();
    syncToolbar();
  }

  function startNextWave() {
    wave++;
    spawnQueue = [];
    const total = 6 + wave * 3;
    for (let i = 0; i < total; i++) {
      if (wave % 5 === 0 && i === total - 1) {
        spawnQueue.push('boss');
      } else if (wave >= 3 && i % 4 === 0) {
        spawnQueue.push('trojan');
      } else if (wave >= 2 && i % 3 === 1) {
        spawnQueue.push('worm');
      } else {
        spawnQueue.push('bug');
      }
    }
    spawnTimer = 0.2;
    api.showToast(wave % 5 === 0 ? `ALERTA: Onda ${wave} — BOSS DDoS!` : `Onda ${wave} iniciada!`);
    syncToolbar();
  }

  function spawnEnemy(kind) {
    const scale = 1 + (wave - 1) * 0.24;
    const cfg = {
      bug:    { hp: 38 * scale,  spd: 68,  reward: 12, pts: 15, r: 10, color: '#ff3d81', coreDmg: 1 },
      worm:   { hp: 26 * scale,  spd: 112, reward: 14, pts: 20, r: 8,  color: '#ffd166', coreDmg: 1 },
      trojan: { hp: 95 * scale,  spd: 46,  reward: 24, pts: 35, r: 13, color: '#a855f7', coreDmg: 2 },
      boss:   { hp: 360 * scale, spd: 38,  reward: 90, pts: 180, r: 17, color: '#ff2455', coreDmg: 5 }
    }[kind];

    enemies.push({
      kind, ...cfg, maxHp: cfg.hp,
      x: PATH_PTS[0].x - 20, y: PATH_PTS[0].y,
      wp: 1, dist: 0, slowTimer: 0
    });
  }

  function reset() {
    watts = 150;
    coreHp = 20;
    score = 0;
    wave = 0;
    waveCountdown = 2.5;
    spawnQueue = [];
    spawnTimer = 0;
    speedMult = 1;
    selectedType = 'laser';
    selectedTower = null;
    towers = [];
    enemies = [];
    beams = [];
    pulses = [];
    syncToolbar();
  }

  function update(rawDt, a) {
    const dt = rawDt * speedMult;

    if (spawnQueue.length > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnEnemy(spawnQueue.shift());
        spawnTimer = Math.max(0.28, 0.72 - wave * 0.025);
      }
    } else if (enemies.length === 0) {
      waveCountdown -= rawDt;
      if (waveCountdown <= 0) startNextWave();
    }

    // Atualiza inimigos
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.slowTimer > 0) e.slowTimer -= dt;
      const spd = e.spd * (e.slowTimer > 0 ? 0.52 : 1);
      const target = PATH_PTS[e.wp];
      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const d = Math.hypot(dx, dy);
      const step = spd * dt;
      if (d <= step) {
        e.x = target.x; e.y = target.y; e.dist += d; e.wp++;
        if (e.wp >= PATH_PTS.length) {
          coreHp -= e.coreDmg;
          FX.burst(e.x, e.y, '#ff3d81', 18, 180);
          FX.addShake(7);
          Sound.hurt();
          enemies.splice(i, 1);
          if (coreHp <= 0) {
            coreHp = 0;
            Sound.gameover();
            a.gameOver(score, `Núcleo S21+ derrubado na Onda ${wave}.`);
            return;
          }
        }
      } else {
        e.x += (dx / d) * step;
        e.y += (dy / d) * step;
        e.dist += step;
      }
    }

    // Torres miram no inimigo mais avançado dentro do alcance
    for (const t of towers) {
      if (t.cd > 0) t.cd -= dt;
      if (t.cd > 0) continue;

      let best = null;
      for (const e of enemies) {
        if (Math.hypot(e.x - t.x, e.y - t.y) <= t.range) {
          if (!best || e.dist > best.dist) best = e;
        }
      }
      if (!best) continue;

      t.cd = t.rate;
      t.angle = Math.atan2(best.y - t.y, best.x - t.x);

      if (t.type === 'laser') {
        best.hp -= t.dmg;
        beams.push({ x1: t.x, y1: t.y, x2: best.x, y2: best.y, color: t.color, life: 0.12 });
        Sound.laser();
      } else {
        // Cryo ou Plasma (dano / slow em área)
        pulses.push({ x: best.x, y: best.y, maxR: t.splash, r: 8, color: t.color, life: 0.24, maxLife: 0.24 });
        beams.push({ x1: t.x, y1: t.y, x2: best.x, y2: best.y, color: t.color, life: 0.14 });
        for (const e of enemies) {
          if (Math.hypot(e.x - best.x, e.y - best.y) <= t.splash) {
            e.hp -= t.dmg;
            if (t.slow > 0) e.slowTimer = 2.3;
          }
        }
        if (t.type === 'cryo') Sound.freeze();
        else { Sound.plasma(); FX.addShake(2.2); }
      }
    }

    // Remove inimigos eliminados
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.hp <= 0) {
        watts += e.reward;
        score += e.pts;
        FX.burst(e.x, e.y, e.color, e.kind === 'boss' ? 28 : 12, 160);
        Sound.explode();
        enemies.splice(i, 1);
        if (enemies.length === 0 && spawnQueue.length === 0) {
          waveCountdown = 4.0;
          score += wave * 25;
          syncToolbar();
        }
      }
    }

    for (let i = beams.length - 1; i >= 0; i--) { beams[i].life -= dt; if (beams[i].life <= 0) beams.splice(i, 1); }
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i]; p.life -= dt;
      p.r = p.maxR * (1 - p.life / p.maxLife);
      if (p.life <= 0) pulses.splice(i, 1);
    }

    a.setStats(score, 'Watts / Núcleo', `${watts}W • ♥${coreHp} • W${wave}`);
  }

  function draw(c) {
    // Fundo circuito escuro
    c.fillStyle = '#070612';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(40, 36, 77, 0.32)';
    c.lineWidth = 1;
    for (let x = 0; x <= W; x += TILE) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y <= H; y += TILE) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }

    // Trilha de dados brilhante
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = '#191536'; c.lineWidth = 34;
    c.beginPath(); PATH_PTS.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke();
    c.strokeStyle = 'rgba(0, 229, 255, 0.35)'; c.lineWidth = 3; c.setLineDash([8, 8]);
    c.beginPath(); PATH_PTS.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke();
    c.restore();

    // Entrada e Núcleo S21+
    const end = PATH_PTS[PATH_PTS.length - 1];
    c.save();
    c.shadowColor = '#39ff9c'; c.shadowBlur = 16;
    c.fillStyle = '#39ff9c';
    c.fillRect(end.x - 16, end.y - 16, 32, 32);
    c.shadowBlur = 0;
    c.fillStyle = '#090814'; c.font = 'bold 10px JetBrains Mono, monospace'; c.textAlign = 'center';
    c.fillText('S21+', end.x, end.y + 4);
    c.restore();

    // Preview de célula ao passar o mouse
    if (hoverCell.c >= 0 && hoverCell.c < COLS && hoverCell.r >= 0 && hoverCell.r < ROWS && !selectedTower) {
      const key = `${hoverCell.c},${hoverCell.r}`;
      const occ = pathCells.has(key) || towers.some((t) => t.c === hoverCell.c && t.r === hoverCell.r);
      const def = TOWER_DEFS[selectedType];
      const cx = hoverCell.c * TILE + TILE / 2;
      const cy = hoverCell.r * TILE + TILE / 2;
      c.fillStyle = occ ? 'rgba(255, 61, 129, 0.18)' : 'rgba(0, 229, 255, 0.16)';
      c.fillRect(hoverCell.c * TILE + 2, hoverCell.r * TILE + 2, TILE - 4, TILE - 4);
      if (!occ) {
        c.strokeStyle = 'rgba(0, 229, 255, 0.32)';
        c.beginPath(); c.arc(cx, cy, def.range, 0, Math.PI * 2); c.stroke();
      }
    }

    // Alcance da torre selecionada
    if (selectedTower) {
      c.fillStyle = 'rgba(0, 229, 255, 0.08)';
      c.strokeStyle = 'rgba(0, 229, 255, 0.55)';
      c.beginPath(); c.arc(selectedTower.x, selectedTower.y, selectedTower.range, 0, Math.PI * 2); c.fill(); c.stroke();
    }

    // Torres
    for (const t of towers) {
      c.save();
      c.translate(t.x, t.y);
      c.fillStyle = '#141229';
      c.strokeStyle = t === selectedTower ? '#ffd166' : t.color;
      c.lineWidth = t === selectedTower ? 2.6 : 1.8;
      c.fillRect(-16, -16, 32, 32);
      c.strokeRect(-16, -16, 32, 32);

      // Canhão giratório
      c.rotate(t.angle || 0);
      c.fillStyle = t.color;
      c.fillRect(-5, -5, 16, 10);
      c.restore();

      // Estrelas de nível
      c.fillStyle = '#ffd166';
      for (let l = 0; l < t.level; l++) {
        c.fillRect(t.x - 11 + l * 8, t.y + 11, 5, 3);
      }
    }

    // Pulsos AOE e Feixes
    for (const p of pulses) {
      c.save();
      c.globalAlpha = Math.max(0, p.life / p.maxLife);
      c.strokeStyle = p.color; c.lineWidth = 3;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.stroke();
      c.restore();
    }
    for (const b of beams) {
      c.save();
      c.strokeStyle = b.color; c.lineWidth = 3; c.shadowColor = b.color; c.shadowBlur = 10;
      c.beginPath(); c.moveTo(b.x1, b.y1); c.lineTo(b.x2, b.y2); c.stroke();
      c.restore();
    }

    // Inimigos + barra de HP
    for (const e of enemies) {
      c.fillStyle = e.slowTimer > 0 ? '#7cf3ff' : e.color;
      c.beginPath(); c.arc(e.x, e.y, e.r, 0, Math.PI * 2); c.fill();
      if (e.hp < e.maxHp) {
        const bw = e.r * 2.2;
        c.fillStyle = '#090814';
        c.fillRect(e.x - bw / 2, e.y - e.r - 7, bw, 4);
        c.fillStyle = '#39ff9c';
        c.fillRect(e.x - bw / 2, e.y - e.r - 7, bw * Math.max(0, e.hp / e.maxHp), 4);
      }
    }
  }

  return {
    kicker: 'S21+ TOWER DEFENSE • ESTRATÉGIA',
    title: 'Defesa do Núcleo S21+',
    desc: 'Posicione torres Laser, Cryo e Plasma no circuito, evolua até Nível 3 e barre as ondas de bugs e Chefes DDoS.',
    hint: 'Clique/Toque no grid para construir ou selecionar torre • Teclas 1, 2, 3 trocam torre • P pausa',
    touchLayout: 'canvas',
    reset, update, draw,
    onPointerMove(x, y) {
      hoverCell = { c: Math.floor(x / TILE), r: Math.floor(y / TILE) };
    },
    onPointerDown(x, y) {
      const c = Math.floor(x / TILE);
      const r = Math.floor(y / TILE);
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;

      const existing = towers.find((t) => t.c === c && t.r === r);
      if (existing) {
        selectedTower = existing === selectedTower ? null : existing;
        Sound.click();
        syncToolbar();
        return;
      }

      if (selectedTower) {
        selectedTower = null;
        syncToolbar();
        return;
      }

      if (pathCells.has(`${c},${r}`)) {
        api.showToast('Não é possível construir sobre a trilha!');
        return;
      }

      const def = TOWER_DEFS[selectedType];
      if (watts < def.cost) {
        api.showToast(`Watts insuficientes (${def.cost}W necessários)`);
        return;
      }
      watts -= def.cost;
      towers.push({
        type: selectedType, c, r,
        x: c * TILE + TILE / 2, y: r * TILE + TILE / 2,
        range: def.range, rate: def.rate, dmg: def.dmg,
        color: def.color, splash: def.splash, slow: def.slow,
        baseCost: def.cost, invested: def.cost, level: 1, cd: 0, angle: 0
      });
      FX.burst(c * TILE + TILE / 2, r * TILE + TILE / 2, def.color, 12, 110);
      Sound.place();
      syncToolbar();
    },
    onKeyDown(e) {
      if (e.key === '1') { selectedType = 'laser'; selectedTower = null; syncToolbar(); }
      else if (e.key === '2') { selectedType = 'cryo'; selectedTower = null; syncToolbar(); }
      else if (e.key === '3') { selectedType = 'plasma'; selectedTower = null; syncToolbar(); }
    }
  };
});