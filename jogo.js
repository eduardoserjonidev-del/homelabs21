(() => {
  'use strict';

  // =========================================================================
  // 1. UTILITÁRIOS GLOBAIS: ÁUDIO SYNTH, PARTÍCULAS, NATAL E AUTENTICAÇÃO
  // =========================================================================
  const canvas = document.getElementById('arcade-canvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;   // 720
  const H = canvas.height;  // 450

  const AUTH_TOKEN_KEY = 's21_auth_token';
  const AUTH_NICK_KEY = 's21_auth_nick';
  const NICK_REGEX = /^[a-zA-Z0-9_.-]{3,15}$/;

  // --- Áudio retrô via Web Audio API (zero arquivo externo) ---
  const Sound = (() => {
    let ac = null;
    let enabled = localStorage.getItem('s21_arcade_sound') !== '0';

    function ctxAudio() {
      if (!enabled) return null;
      if (!ac) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) ac = new AudioCtx();
      }
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
      return ac;
    }

    function tone(freq, dur = 0.08, type = 'square', vol = 0.08, slideTo = null) {
      const a = ctxAudio();
      if (!a) return;
      const now = a.currentTime;
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain).connect(a.destination);
      osc.start(now);
      osc.stop(now + dur);
    }

    return {
      isEnabled: () => enabled,
      toggle() {
        enabled = !enabled;
        localStorage.setItem('s21_arcade_sound', enabled ? '1' : '0');
        return enabled;
      },
      eat: () => tone(520, 0.07, 'triangle', 0.1, 880),
      bonus: () => { tone(660, 0.08, 'sine', 0.1, 1080); setTimeout(() => tone(990, 0.12, 'triangle', 0.09, 1320), 65); },
      shoot: () => tone(780, 0.08, 'sawtooth', 0.06, 220),
      hit: () => tone(300, 0.09, 'square', 0.08, 120),
      explode: () => tone(150, 0.22, 'sawtooth', 0.11, 42),
      hurt: () => tone(210, 0.25, 'sawtooth', 0.12, 70),
      gameover: () => {
        tone(340, 0.14, 'sawtooth', 0.09, 260);
        setTimeout(() => tone(240, 0.16, 'sawtooth', 0.09, 180), 130);
        setTimeout(() => tone(160, 0.3, 'sawtooth', 0.1, 75), 280);
      }
    };
  })();

  // --- Filtro de Natal sincronizado com o portal ---
  (() => {
    const btn = document.getElementById('natal-toggle');
    let on = localStorage.getItem('s21_natal') !== '0';
    function sync() {
      document.body.classList.toggle('natal-mode', on);
      if (!btn) return;
      btn.classList.toggle('off', !on);
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? 'natal: on' : 'natal: off';
    }
    btn?.addEventListener('click', () => {
      on = !on;
      localStorage.setItem('s21_natal', on ? '1' : '0');
      sync();
    });
    sync();
  })();

  // --- Botão de Som ---
  (() => {
    const btn = document.getElementById('sound-toggle');
    function sync() {
      if (!btn) return;
      const on = Sound.isEnabled();
      btn.classList.toggle('off', !on);
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? 'som: on' : 'som: off';
    }
    btn?.addEventListener('click', () => {
      Sound.toggle();
      sync();
    });
    sync();
  })();

  // --- Partículas e Screen Shake compartilhados ---
  const FX = {
    particles: [],
    shake: 0,
    burst(x, y, color, count = 14, speed = 150) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.3 + Math.random() * 0.7) * speed;
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.3 + Math.random() * 0.35,
          maxLife: 0.65,
          size: 2 + Math.random() * 3,
          color
        });
      }
    },
    addShake(amount) {
      this.shake = Math.min(12, this.shake + amount);
    },
    reset() {
      this.particles.length = 0;
      this.shake = 0;
    },
    update(dt) {
      this.shake = Math.max(0, this.shake - dt * 28);
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
    },
    draw(c) {
      for (const p of this.particles) {
        c.globalAlpha = Math.max(0, p.life / p.maxLife);
        c.fillStyle = p.color;
        c.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      }
      c.globalAlpha = 1;
    }
  };

  // =========================================================================
  // 2. SISTEMA DE CONTA UNIFICADA E RANKING GLOBAL (/api/arcade/*)
  // =========================================================================
  const Auth = {
    token: localStorage.getItem(AUTH_TOKEN_KEY) || '',
    nick: localStorage.getItem(AUTH_NICK_KEY) || '',
    mode: 'login', // 'login' | 'register'

    setSession(token, nick) {
      this.token = token || '';
      this.nick = nick || '';
      if (this.token && this.nick) {
        localStorage.setItem(AUTH_TOKEN_KEY, this.token);
        localStorage.setItem(AUTH_NICK_KEY, this.nick);
      } else {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        localStorage.removeItem(AUTH_NICK_KEY);
      }
      this.syncUI();
    },

    syncUI() {
      const guest = document.getElementById('auth-guest');
      const profile = document.getElementById('auth-profile');
      const nickEl = document.getElementById('profile-nick');
      const hudPill = document.getElementById('hud-user-pill');
      const logged = Boolean(this.token && this.nick);

      guest?.classList.toggle('hidden', logged);
      profile?.classList.toggle('hidden', !logged);
      if (nickEl && logged) nickEl.textContent = `@${this.nick}`;
      if (hudPill) {
        hudPill.textContent = logged ? `@${this.nick}` : 'visitante';
        hudPill.classList.toggle('user-active', logged);
      }
    },

    async verify() {
      if (!this.token) {
        this.syncUI();
        return;
      }
      try {
        const res = await fetch('/api/arcade/me', {
          headers: { Authorization: `Bearer ${this.token}` },
          cache: 'no-store'
        });
        if (res.status === 401) {
          this.setSession('', '');
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data.nick) this.setSession(this.token, data.nick);
        }
      } catch {
        // Mantém estado local se servidor estiver indisponível momentaneamente
      }
      this.syncUI();
    }
  };

  let activeRankGame = 'snake';

  async function loadRanking(gameId = activeRankGame) {
    activeRankGame = gameId;
    document.querySelectorAll('.rank-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.rank === gameId);
    });

    const list = document.getElementById('rank-list');
    if (!list) return;
    list.textContent = '';

    const loading = document.createElement('li');
    loading.className = 'rank-empty';
    loading.textContent = 'Carregando ranking...';
    list.appendChild(loading);

    try {
      const res = await fetch(`/api/arcade/ranking?jogo=${encodeURIComponent(gameId)}`, {
        cache: 'no-store'
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const rows = Array.isArray(data.ranking) ? data.ranking : [];

      list.textContent = '';
      if (!rows.length) {
        const empty = document.createElement('li');
        empty.className = 'rank-empty';
        empty.textContent = 'Nenhuma pontuação registrada ainda. Seja o 1º!';
        list.appendChild(empty);
        return;
      }

      rows.forEach((row, idx) => {
        const li = document.createElement('li');
        li.className = 'rank-row';
        if (Auth.nick && row.nick === Auth.nick) li.classList.add('me');

        const pos = document.createElement('span');
        pos.className = 'rank-pos';
        pos.textContent = `#${idx + 1}`;

        const nick = document.createElement('span');
        nick.className = 'rank-nick';
        nick.textContent = row.nick;

        const pts = document.createElement('span');
        pts.className = 'rank-pts';
        pts.textContent = `${Number(row.pontos)} pts`;

        li.append(pos, nick, pts);
        list.appendChild(li);
      });
    } catch {
      list.textContent = '';
      const fallback = document.createElement('li');
      fallback.className = 'rank-empty';
      const localBest = Number(localStorage.getItem(`s21_best_${gameId}`) || 0);
      fallback.textContent = localBest > 0
        ? `API de ranking pendente no S21+. Seu recorde local aqui: ${localBest} pts.`
        : 'API de ranking ainda não ativada no S21+. Jogue para testar localmente!';
      list.appendChild(fallback);
    }
  }

  async function submitScore(gameId, score, durationMs) {
    const cleanScore = Math.max(0, Math.floor(score));
    const localKey = `s21_best_${gameId}`;
    const prevLocal = Number(localStorage.getItem(localKey) || 0);
    if (cleanScore > prevLocal) {
      localStorage.setItem(localKey, String(cleanScore));
    }

    if (!Auth.token || cleanScore <= 0) {
      return { savedRemote: false, message: Auth.token ? '' : 'Entre ou crie um nick para entrar no Ranking Global.' };
    }

    try {
      const res = await fetch('/api/arcade/score', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${Auth.token}`
        },
        body: JSON.stringify({
          jogo: gameId,
          pontos: cleanScore,
          duracao_ms: Math.max(1000, Math.round(durationMs))
        })
      });
      if (res.status === 401) {
        Auth.setSession('', '');
        return { savedRemote: false, message: 'Sessão expirada. Faça login novamente para salvar.' };
      }
      if (!res.ok) throw new Error();
      const data = await res.json();
      loadRanking(gameId);
      return {
        savedRemote: true,
        message: data.novoRecorde ? 'Novo recorde salvo no Ranking Global!' : 'Pontuação registrada na sua conta.'
      };
    } catch {
      return { savedRemote: false, message: 'Recorde salvo localmente (API do servidor indisponível).' };
    }
  }

  // Formulário de Login / Cadastro
  (() => {
    const tabLogin = document.getElementById('tab-login');
    const tabReg = document.getElementById('tab-register');
    const form = document.getElementById('auth-form');
    const nickInput = document.getElementById('input-nick');
    const passInput = document.getElementById('input-pass');
    const msgEl = document.getElementById('auth-msg');
    const submitBtn = document.getElementById('auth-submit');
    const logoutBtn = document.getElementById('btn-logout');

    function setMsg(text, cls = '') {
      if (!msgEl) return;
      msgEl.textContent = text;
      msgEl.className = `auth-msg ${cls}`.trim();
    }

    function setMode(mode) {
      Auth.mode = mode;
      tabLogin?.classList.toggle('active', mode === 'login');
      tabReg?.classList.toggle('active', mode === 'register');
      if (submitBtn) submitBtn.textContent = mode === 'login' ? 'Entrar na conta' : 'Criar conta no S21+';
      setMsg('');
    }

    tabLogin?.addEventListener('click', () => setMode('login'));
    tabReg?.addEventListener('click', () => setMode('register'));

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nick = (nickInput?.value || '').trim();
      const senha = passInput?.value || '';

      if (!NICK_REGEX.test(nick)) {
        setMsg('Nick: 3 a 15 caracteres (letras, números, _, -, .).', 'err');
        return;
      }
      if (senha.length < 4 || senha.length > 8) {
        setMsg('Senha deve ter entre 4 e 8 caracteres.', 'err');
        return;
      }

      setMsg('Autenticando no S21+...');
      const endpoint = Auth.mode === 'register' ? '/api/arcade/register' : '/api/arcade/login';

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nick, senha })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setMsg(data.erro || `Falha (HTTP ${res.status}).`, 'err');
          return;
        }
        Auth.setSession(data.token, data.nick);
        if (passInput) passInput.value = '';
        setMsg(`Bem-vindo, ${data.nick}!`, 'ok');
        loadRanking(activeRankGame);
      } catch {
        setMsg('API /api/arcade ainda não configurada no servidor S21+.', 'err');
      }
    });

    logoutBtn?.addEventListener('click', async () => {
      if (Auth.token) {
        fetch('/api/arcade/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${Auth.token}` }
        }).catch(() => {});
      }
      Auth.setSession('', '');
      loadRanking(activeRankGame);
    });

    document.querySelectorAll('.rank-tab').forEach((t) => {
      t.addEventListener('click', () => loadRanking(t.dataset.rank));
    });
    document.getElementById('btn-refresh-rank')?.addEventListener('click', () => loadRanking(activeRankGame));
  })();

  // =========================================================================
  // 3. CONTROLE DE TECLADO + TOQUE COMPARTILHADO
  // =========================================================================
  const Keys = Object.create(null);

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key)) {
      e.preventDefault();
    }
    Keys[e.code] = true;
    Keys[e.key.toLowerCase()] = true;
    Host.onKeyDown(e);
  });

  window.addEventListener('keyup', (e) => {
    Keys[e.code] = false;
    Keys[e.key.toLowerCase()] = false;
  });

  // =========================================================================
  // 4. JOGO 1: CYBER SNAKE (OVERCLOCK)
  // =========================================================================
  function createSnakeGame() {
    const CELL = 30;
    const COLS = Math.floor(W / CELL); // 24
    const ROWS = Math.floor(H / CELL); // 15

    let snake = [];
    let dir = { x: 1, y: 0 };
    let queue = [];
    let food = { x: 14, y: 7 };
    let bonus = null;
    let eatenCount = 0;
    let score = 0;
    let stepAcc = 0;
    let stepTime = 0.135;
    let time = 0;

    function randomFreeCell() {
      for (let tries = 0; tries < 200; tries++) {
        const x = Math.floor(Math.random() * COLS);
        const y = Math.floor(Math.random() * ROWS);
        const hitSnake = snake.some((s) => s.x === x && s.y === y);
        const hitFood = food && food.x === x && food.y === y;
        const hitBonus = bonus && bonus.x === x && bonus.y === y;
        if (!hitSnake && !hitFood && !hitBonus) return { x, y };
      }
      return { x: 0, y: 0 };
    }

    function queueDir(nx, ny) {
      const last = queue.length ? queue[queue.length - 1] : dir;
      if (last.x + nx === 0 && last.y + ny === 0) return;
      if (last.x === nx && last.y === ny) return;
      if (queue.length < 2) queue.push({ x: nx, y: ny });
    }

    function reset() {
      snake = [
        { x: 6, y: 7 },
        { x: 5, y: 7 },
        { x: 4, y: 7 }
      ];
      dir = { x: 1, y: 0 };
      queue = [];
      eatenCount = 0;
      score = 0;
      stepAcc = 0;
      stepTime = 0.135;
      bonus = null;
      food = randomFreeCell();
      FX.reset();
    }

    function update(dt, api) {
      time += dt;
      if (bonus) {
        bonus.ttl -= dt;
        if (bonus.ttl <= 0) bonus = null;
      }

      stepAcc += dt;
      while (stepAcc >= stepTime) {
        stepAcc -= stepTime;
        if (queue.length) dir = queue.shift();

        const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

        // Colisão com borda ou corpo
        if (
          head.x < 0 || head.x >= COLS ||
          head.y < 0 || head.y >= ROWS ||
          snake.some((s) => s.x === head.x && s.y === head.y)
        ) {
          FX.burst(snake[0].x * CELL + CELL / 2, snake[0].y * CELL + CELL / 2, '#ff3d81', 26, 220);
          FX.addShake(9);
          Sound.gameover();
          api.gameOver(score);
          return;
        }

        snake.unshift(head);

        if (head.x === food.x && head.y === food.y) {
          score += 10;
          eatenCount++;
          stepTime = Math.max(0.062, 0.135 - eatenCount * 0.0022);
          FX.burst(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, '#00e5ff', 14, 150);
          Sound.eat();
          food = randomFreeCell();

          if (eatenCount % 5 === 0 && !bonus) {
            const c = randomFreeCell();
            bonus = { x: c.x, y: c.y, ttl: 6.5, max: 6.5 };
          }
        } else if (bonus && head.x === bonus.x && head.y === bonus.y) {
          score += 50;
          FX.burst(bonus.x * CELL + CELL / 2, bonus.y * CELL + CELL / 2, '#ffd166', 22, 190);
          FX.addShake(4);
          Sound.bonus();
          bonus = null;
        } else {
          snake.pop();
        }
      }

      const speedMult = (0.135 / stepTime).toFixed(1);
      api.setStats(score, 'Velocidade', `${speedMult}x`);
    }

    function draw(c) {
      // Fundo + grade neon
      c.fillStyle = '#070611';
      c.fillRect(0, 0, W, H);
      c.strokeStyle = 'rgba(40, 36, 77, 0.35)';
      c.lineWidth = 1;
      for (let x = 0; x <= W; x += CELL) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke();
      }
      for (let y = 0; y <= H; y += CELL) {
        c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke();
      }

      // Comida normal (pacote ciano pulsante)
      const pulse = 0.85 + Math.sin(time * 7) * 0.15;
      const fx = food.x * CELL + CELL / 2;
      const fy = food.y * CELL + CELL / 2;
      c.save();
      c.shadowColor = '#00e5ff';
      c.shadowBlur = 16;
      c.fillStyle = '#00e5ff';
      c.beginPath();
      c.arc(fx, fy, (CELL * 0.32) * pulse, 0, Math.PI * 2);
      c.fill();
      c.restore();

      // Bônus Overclock (dourado/magenta com anel de tempo)
      if (bonus) {
        const bx = bonus.x * CELL + CELL / 2;
        const by = bonus.y * CELL + CELL / 2;
        c.save();
        c.shadowColor = '#ffd166';
        c.shadowBlur = 18;
        c.fillStyle = '#ffd166';
        c.fillRect(bx - 7, by - 7, 14, 14);
        c.strokeStyle = '#ff3d81';
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(bx, by, 13, -Math.PI / 2, -Math.PI / 2 + (bonus.ttl / bonus.max) * Math.PI * 2);
        c.stroke();
        c.restore();
      }

      // Corpo da cobra em degradê ciano -> magenta
      for (let i = snake.length - 1; i >= 0; i--) {
        const seg = snake[i];
        const ratio = i / Math.max(1, snake.length - 1);
        const pad = i === 0 ? 2 : 3.5;
        const r = Math.round(0 + ratio * 255);
        const g = Math.round(229 - ratio * 168);
        const b = Math.round(255 - ratio * 126);

        c.fillStyle = `rgb(${r},${g},${b})`;
        if (i === 0) {
          c.shadowColor = '#00e5ff';
          c.shadowBlur = 14;
        } else {
          c.shadowBlur = 0;
        }
        c.fillRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2);

        // Olhos na cabeça
        if (i === 0) {
          c.shadowBlur = 0;
          c.fillStyle = '#090814';
          const cx = seg.x * CELL + CELL / 2 + dir.x * 5;
          const cy = seg.y * CELL + CELL / 2 + dir.y * 5;
          const ex = dir.y !== 0 ? 5 : 0;
          const ey = dir.x !== 0 ? 5 : 0;
          c.fillRect(cx - ex - 2, cy - ey - 2, 4, 4);
          c.fillRect(cx + ex - 2, cy + ey - 2, 4, 4);
        }
      }
      c.shadowBlur = 0;
    }

    return {
      id: 'snake',
      kicker: 'CYBER SNAKE • OVERCLOCK',
      title: 'Cyber Snake',
      desc: 'Colete pacotes de dados ciano (+10) e núcleos Overclock (+50) antes que expirem.',
      hint: 'Teclado: Setas / WASD • Espaço pausa • Celular: deslize ou D-pad',
      touchLayout: 'dpad',
      reset,
      update,
      draw,
      onKeyDown(e) {
        const k = e.key.toLowerCase();
        if (k === 'arrowup' || k === 'w') queueDir(0, -1);
        else if (k === 'arrowdown' || k === 's') queueDir(0, 1);
        else if (k === 'arrowleft' || k === 'a') queueDir(-1, 0);
        else if (k === 'arrowright' || k === 'd') queueDir(1, 0);
      },
      onTouchAction(act) {
        if (act === 'up') queueDir(0, -1);
        else if (act === 'down') queueDir(0, 1);
        else if (act === 'left') queueDir(-1, 0);
        else if (act === 'right') queueDir(1, 0);
      },
      onSwipe(dx, dy) {
        if (Math.abs(dx) > Math.abs(dy)) queueDir(dx > 0 ? 1 : -1, 0);
        else queueDir(0, dy > 0 ? 1 : -1);
      }
    };
  }

  // =========================================================================
  // 5. JOGO 2: PACKET INVADERS (ARCADE SHOOTER)
  // =========================================================================
  function createInvadersGame() {
    let player = { x: W / 2, y: H - 40, w: 42, h: 18, vx: 0, cd: 0, lives: 3, invuln: 0, dualTimer: 0 };
    let bullets = [];
    let enemyBullets = [];
    let enemies = [];
    let shields = [];
    let powerups = [];
    let stars = Array.from({ length: 48 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: 1 + Math.random() * 1.5,
      v: 18 + Math.random() * 40
    }));
    let formationDir = 1;
    let wave = 1;
    let score = 0;
    let enemyFireTimer = 0.9;
    let touchState = { left: false, right: false, fire: false };

    function buildShields() {
      shields = [];
      const bases = [140, 360, 580];
      for (const bx of bases) {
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
      const rows = 4;
      const cols = 9;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const type = r === 0 ? 'elite' : r === 1 ? 'tank' : 'scout';
          enemies.push({
            x: 110 + c * 58,
            y: 54 + r * 40,
            w: 30,
            h: 20,
            type,
            hp: type === 'tank' ? 2 : 1,
            pts: type === 'elite' ? 40 : type === 'tank' ? 25 : 15
          });
        }
      }
      enemyFireTimer = Math.max(0.35, 1.0 - num * 0.08);
    }

    function reset() {
      player = { x: W / 2, y: H - 40, w: 42, h: 18, vx: 0, cd: 0, lives: 3, invuln: 0, dualTimer: 0 };
      bullets = [];
      enemyBullets = [];
      powerups = [];
      wave = 1;
      score = 0;
      touchState = { left: false, right: false, fire: false };
      buildShields();
      spawnWave(1);
      FX.reset();
    }

    function firePlayer() {
      if (player.cd > 0) return;
      player.cd = player.dualTimer > 0 ? 0.16 : 0.21;
      if (player.dualTimer > 0) {
        bullets.push({ x: player.x - 13, y: player.y - 12, vy: -520 });
        bullets.push({ x: player.x + 13, y: player.y - 12, vy: -520 });
      } else {
        bullets.push({ x: player.x, y: player.y - 14, vy: -520 });
      }
      Sound.shoot();
    }

    function update(dt, api) {
      // Estrelas de fundo
      for (const st of stars) {
        st.y += st.v * dt;
        if (st.y > H) { st.y = 0; st.x = Math.random() * W; }
      }

      // Movimento suave do jogador
      const moveL = Keys.ArrowLeft || Keys.a || touchState.left;
      const moveR = Keys.ArrowRight || Keys.d || touchState.right;
      const targetVx = (moveR ? 1 : 0) * 350 - (moveL ? 1 : 0) * 350;
      player.vx += (targetVx - player.vx) * Math.min(1, dt * 16);
      player.x = Math.max(28, Math.min(W - 28, player.x + player.vx * dt));

      if (player.cd > 0) player.cd -= dt;
      if (player.invuln > 0) player.invuln -= dt;
      if (player.dualTimer > 0) player.dualTimer -= dt;

      if (Keys.Space || Keys[' '] || Keys.ArrowUp || Keys.w || touchState.fire) {
        firePlayer();
      }

      // Tiros do jogador
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.y += b.vy * dt;
        if (b.y < -12) { bullets.splice(i, 1); continue; }

        // Acerto em escudos
        let hit = false;
        for (let s = shields.length - 1; s >= 0; s--) {
          const sh = shields[s];
          if (b.x > sh.x && b.x < sh.x + sh.w && b.y > sh.y && b.y < sh.y + sh.h) {
            sh.hp--;
            if (sh.hp <= 0) shields.splice(s, 1);
            bullets.splice(i, 1);
            hit = true;
            break;
          }
        }
        if (hit) continue;

        // Acerto em inimigos
        for (let e = enemies.length - 1; e >= 0; e--) {
          const en = enemies[e];
          if (
            b.x > en.x - en.w / 2 && b.x < en.x + en.w / 2 &&
            b.y > en.y - en.h / 2 && b.y < en.y + en.h / 2
          ) {
            bullets.splice(i, 1);
            en.hp--;
            if (en.hp <= 0) {
              score += en.pts;
              const col = en.type === 'elite' ? '#ff3d81' : en.type === 'tank' ? '#ffd166' : '#00e5ff';
              FX.burst(en.x, en.y, col, 16, 170);
              FX.addShake(3);
              Sound.explode();
              if (Math.random() < 0.11) {
                powerups.push({
                  x: en.x, y: en.y, vy: 110,
                  kind: Math.random() < 0.72 ? 'dual' : 'life'
                });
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

      // Movimento da formação inimiga
      const speed = (36 + wave * 11) * (1 + (36 - enemies.length) * 0.055);
      let touchEdge = false;
      for (const en of enemies) {
        en.x += formationDir * speed * dt;
        if (en.x < 28 || en.x > W - 28) touchEdge = true;
      }
      if (touchEdge) {
        formationDir *= -1;
        for (const en of enemies) {
          en.y += 18;
          if (en.y > H - 68) {
            Sound.gameover();
            api.gameOver(score);
            return;
          }
        }
      }

      // Disparos inimigos
      enemyFireTimer -= dt;
      if (enemyFireTimer <= 0 && enemies.length) {
        const shooter = enemies[Math.floor(Math.random() * enemies.length)];
        enemyBullets.push({ x: shooter.x, y: shooter.y + 12, vy: 220 + wave * 18 });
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
            sh.hp--;
            if (sh.hp <= 0) shields.splice(s, 1);
            FX.burst(eb.x, eb.y, '#39ff9c', 5, 80);
            enemyBullets.splice(i, 1);
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        if (
          player.invuln <= 0 &&
          Math.abs(eb.x - player.x) < player.w * 0.5 &&
          Math.abs(eb.y - player.y) < player.h * 0.7
        ) {
          enemyBullets.splice(i, 1);
          player.lives--;
          player.invuln = 1.4;
          FX.burst(player.x, player.y, '#ff3d81', 22, 200);
          FX.addShake(8);
          Sound.hurt();
          if (player.lives <= 0) {
            Sound.gameover();
            api.gameOver(score);
            return;
          }
        }
      }

      // Power-ups
      for (let i = powerups.length - 1; i >= 0; i--) {
        const p = powerups[i];
        p.y += p.vy * dt;
        if (p.y > H + 15) { powerups.splice(i, 1); continue; }
        if (Math.abs(p.x - player.x) < 28 && Math.abs(p.y - player.y) < 22) {
          if (p.kind === 'dual') player.dualTimer = 7.5;
          else player.lives = Math.min(5, player.lives + 1);
          Sound.bonus();
          FX.burst(player.x, player.y, '#39ff9c', 16, 150);
          powerups.splice(i, 1);
        }
      }

      // Próxima onda
      if (enemies.length === 0) {
        wave++;
        score += 100;
        Sound.bonus();
        spawnWave(wave);
      }

      api.setStats(score, 'Onda / Vidas', `W${wave} • ${'♥'.repeat(player.lives)}`);
    }

    function draw(c) {
      c.fillStyle = '#070611';
      c.fillRect(0, 0, W, H);

      // Estrelas
      c.fillStyle = 'rgba(166, 161, 200, 0.45)';
      for (const st of stars) c.fillRect(st.x, st.y, st.s, st.s);

      // Escudos de firewall
      for (const sh of shields) {
        c.fillStyle = sh.hp === 2 ? '#39ff9c' : 'rgba(57, 255, 156, 0.45)';
        c.fillRect(sh.x, sh.y, sh.w, sh.h);
      }

      // Inimigos
      for (const en of enemies) {
        const col = en.type === 'elite' ? '#ff3d81' : en.type === 'tank' ? '#ffd166' : '#00e5ff';
        c.fillStyle = col;
        c.fillRect(en.x - 13, en.y - 7, 26, 12);
        c.fillRect(en.x - 8, en.y - 11, 16, 4);
        c.fillRect(en.x - 15, en.y + 3, 5, 5);
        c.fillRect(en.x + 10, en.y + 3, 5, 5);
        c.fillStyle = '#090814';
        c.fillRect(en.x - 6, en.y - 3, 4, 4);
        c.fillRect(en.x + 2, en.y - 3, 4, 4);
      }

      // Power-ups
      for (const p of powerups) {
        c.fillStyle = p.kind === 'dual' ? '#00e5ff' : '#39ff9c';
        c.fillRect(p.x - 9, p.y - 9, 18, 18);
        c.fillStyle = '#090814';
        c.font = 'bold 11px JetBrains Mono, monospace';
        c.textAlign = 'center';
        c.fillText(p.kind === 'dual' ? '2X' : '+1', p.x, p.y + 4);
      }

      // Tiros
      c.fillStyle = '#00e5ff';
      for (const b of bullets) c.fillRect(b.x - 2, b.y - 8, 4, 14);
      c.fillStyle = '#ff3d81';
      for (const eb of enemyBullets) c.fillRect(eb.x - 2.5, eb.y - 6, 5, 12);

      // Nave do jogador
      if (player.invuln <= 0 || Math.floor(player.invuln * 14) % 2 === 0) {
        c.save();
        c.shadowColor = player.dualTimer > 0 ? '#ffd166' : '#00e5ff';
        c.shadowBlur = 14;
        c.fillStyle = player.dualTimer > 0 ? '#ffd166' : '#00e5ff';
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
      id: 'invaders',
      kicker: 'PACKET INVADERS • FIREWALL DEFENSE',
      title: 'Packet Invaders',
      desc: 'Destrua ondas de pacotes maliciosos, proteja o firewall e pegue power-ups 2X e +1 vida.',
      hint: 'Teclado: ← → ou A/D movem • Espaço atira • Celular: botões abaixo',
      touchLayout: 'shooter',
      reset,
      update,
      draw,
      onTouchHold(act, pressed) {
        if (act in touchState) touchState[act] = pressed;
      }
    };
  }

  // =========================================================================
  // 6. JOGO 3: DEMO RAYCASTER 3D (MOTOR DDA + Z-BUFFER SPRITES)
  // =========================================================================
  function createRaycasterGame() {
    // 1 = Rack Ciano, 2 = Firewall Magenta, 3 = Núcleo Roxo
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
    const MAP_H = MAP.length;
    const MAP_W = MAP[0].length;
    const STRIP = 2;
    const RAYS = Math.floor(W / STRIP);
    const zBuffer = new Float32Array(RAYS);

    // Sprite procedural do Drone Corrompido (32x32 em canvas offscreen)
    const droneTex = document.createElement('canvas');
    droneTex.width = 32;
    droneTex.height = 32;
    const dctx = droneTex.getContext('2d');
    dctx.fillStyle = '#ff3d81';
    dctx.beginPath(); dctx.arc(16, 16, 12, 0, Math.PI * 2); dctx.fill();
    dctx.fillStyle = '#090814';
    dctx.beginPath(); dctx.arc(16, 16, 8, 0, Math.PI * 2); dctx.fill();
    dctx.fillStyle = '#00e5ff';
    dctx.beginPath(); dctx.arc(16, 16, 4.5, 0, Math.PI * 2); dctx.fill();
    dctx.fillStyle = '#ffd166';
    dctx.fillRect(14, 2, 4, 4);
    dctx.fillRect(14, 26, 4, 4);
    dctx.fillRect(2, 14, 4, 4);
    dctx.fillRect(26, 14, 4, 4);

    let p = { x: 2.5, y: 2.5, dirX: 1, dirY: 0, planeX: 0, planeY: 0.66, hp: 100 };
    let drones = [];
    let score = 0;
    let wave = 1;
    let recoil = 0;
    let muzzle = 0;
    let hitMarker = 0;
    let damageFlash = 0;
    let fireCd = 0;
    let touchState = { up: false, down: false, left: false, right: false, fire: false };

    function isOpen(x, y) {
      const mx = Math.floor(x);
      const my = Math.floor(y);
      if (my < 0 || my >= MAP_H || mx < 0 || mx >= MAP_W) return false;
      return MAP[my][mx] === 0;
    }

    function spawnDrones(count) {
      drones = [];
      let guard = 0;
      while (drones.length < count && guard < 300) {
        guard++;
        const x = 1.5 + Math.random() * (MAP_W - 3);
        const y = 1.5 + Math.random() * (MAP_H - 3);
        if (!isOpen(x, y)) continue;
        if (Math.hypot(x - p.x, y - p.y) < 3.5) continue;
        drones.push({ x, y, hp: 2 + Math.floor(wave / 3), speed: 0.85 + wave * 0.12, hurt: 0 });
      }
    }

    function rotatePlayer(angle) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const oldDirX = p.dirX;
      p.dirX = p.dirX * cos - p.dirY * sin;
      p.dirY = oldDirX * sin + p.dirY * cos;
      const oldPlaneX = p.planeX;
      p.planeX = p.planeX * cos - p.planeY * sin;
      p.planeY = oldPlaneX * sin + p.planeY * cos;
    }

    function reset() {
      p = { x: 2.5, y: 2.5, dirX: 1, dirY: 0, planeX: 0, planeY: 0.66, hp: 100 };
      score = 0;
      wave = 1;
      recoil = 0;
      muzzle = 0;
      hitMarker = 0;
      damageFlash = 0;
      fireCd = 0;
      touchState = { up: false, down: false, left: false, right: false, fire: false };
      spawnDrones(4);
      FX.reset();
    }

    function shootRay() {
      if (fireCd > 0) return;
      fireCd = 0.24;
      recoil = 1;
      muzzle = 0.08;
      Sound.shoot();

      // Verifica o drone mais próximo alinhado à mira central e visível no Z-buffer
      let bestIdx = -1;
      let bestDist = Infinity;
      const invDet = 1.0 / (p.planeX * p.dirY - p.dirX * p.planeY);
      const centerCol = Math.floor(RAYS / 2);

      for (let i = 0; i < drones.length; i++) {
        const d = drones[i];
        const sx = d.x - p.x;
        const sy = d.y - p.y;
        const tx = invDet * (p.dirY * sx - p.dirX * sy);
        const ty = invDet * (-p.planeY * sx + p.planeX * sy);
        if (ty <= 0.15) continue;
        const screenX = (W / 2) * (1 + tx / ty);
        const hitRadius = Math.max(18, (H / ty) * 0.28);
        if (Math.abs(screenX - W / 2) <= hitRadius && ty < zBuffer[centerCol] + 0.15 && ty < bestDist) {
          bestDist = ty;
          bestIdx = i;
        }
      }

      if (bestIdx !== -1) {
        const target = drones[bestIdx];
        target.hp--;
        target.hurt = 0.14;
        hitMarker = 0.18;
        if (target.hp <= 0) {
          score += 50;
          drones.splice(bestIdx, 1);
          FX.addShake(4);
          Sound.explode();
        } else {
          Sound.hit();
        }
      }
    }

    function update(dt, api) {
      const moveSpeed = 3.1 * dt;
      const rotSpeed = 2.35 * dt;

      if (Keys.ArrowLeft || Keys.a || touchState.left) rotatePlayer(-rotSpeed);
      if (Keys.ArrowRight || Keys.d || touchState.right) rotatePlayer(rotSpeed);

      let step = 0;
      if (Keys.ArrowUp || Keys.w || touchState.up) step += moveSpeed;
      if (Keys.ArrowDown || Keys.s || touchState.down) step -= moveSpeed;

      if (step !== 0) {
        const margin = step > 0 ? 0.24 : -0.24;
        const nx = p.x + p.dirX * step;
        const ny = p.y + p.dirY * step;
        if (isOpen(nx + p.dirX * margin, p.y)) p.x = nx;
        if (isOpen(p.x, ny + p.dirY * margin)) p.y = ny;
      }

      if (fireCd > 0) fireCd -= dt;
      if (recoil > 0) recoil = Math.max(0, recoil - dt * 5.5);
      if (muzzle > 0) muzzle = Math.max(0, muzzle - dt);
      if (hitMarker > 0) hitMarker = Math.max(0, hitMarker - dt);
      if (damageFlash > 0) damageFlash = Math.max(0, damageFlash - dt * 2.5);

      if (Keys.Space || Keys[' '] || touchState.fire) shootRay();

      // IA dos drones corrompidos
      for (const d of drones) {
        if (d.hurt > 0) d.hurt -= dt;
        const dx = p.x - d.x;
        const dy = p.y - d.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.65) {
          const vx = (dx / dist) * d.speed * dt;
          const vy = (dy / dist) * d.speed * dt;
          if (isOpen(d.x + vx, d.y)) d.x += vx;
          if (isOpen(d.x, d.y + vy)) d.y += vy;
        } else {
          p.hp -= 24 * dt;
          if (damageFlash <= 0.05) {
            damageFlash = 0.45;
            Sound.hurt();
          }
          if (p.hp <= 0) {
            p.hp = 0;
            Sound.gameover();
            api.gameOver(score);
            return;
          }
        }
      }

      if (drones.length === 0) {
        wave++;
        score += 120;
        p.hp = Math.min(100, p.hp + 20);
        Sound.bonus();
        spawnDrones(3 + wave);
      }

      api.setStats(score, 'Onda / HP', `W${wave} • ${Math.ceil(p.hp)}%`);
    }

    function draw(c) {
      // Teto e chão com gradiente cyberpunk
      const ceilGrad = c.createLinearGradient(0, 0, 0, H / 2);
      ceilGrad.addColorStop(0, '#070512');
      ceilGrad.addColorStop(1, '#141030');
      c.fillStyle = ceilGrad;
      c.fillRect(0, 0, W, H / 2);

      const floorGrad = c.createLinearGradient(0, H / 2, 0, H);
      floorGrad.addColorStop(0, '#100d24');
      floorGrad.addColorStop(1, '#06050e');
      c.fillStyle = floorGrad;
      c.fillRect(0, H / 2, W, H / 2);

      // Raycasting DDA
      for (let col = 0; col < RAYS; col++) {
        const cameraX = (2 * col) / RAYS - 1;
        const rayDirX = p.dirX + p.planeX * cameraX;
        const rayDirY = p.dirY + p.planeY * cameraX;

        let mapX = Math.floor(p.x);
        let mapY = Math.floor(p.y);
        const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
        const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);

        let stepX, stepY, sideDistX, sideDistY;
        if (rayDirX < 0) {
          stepX = -1; sideDistX = (p.x - mapX) * deltaDistX;
        } else {
          stepX = 1; sideDistX = (mapX + 1.0 - p.x) * deltaDistX;
        }
        if (rayDirY < 0) {
          stepY = -1; sideDistY = (p.y - mapY) * deltaDistY;
        } else {
          stepY = 1; sideDistY = (mapY + 1.0 - p.y) * deltaDistY;
        }

        let hit = 0;
        let side = 0;
        let steps = 0;
        while (hit === 0 && steps < 32) {
          steps++;
          if (sideDistX < sideDistY) {
            sideDistX += deltaDistX;
            mapX += stepX;
            side = 0;
          } else {
            sideDistY += deltaDistY;
            mapY += stepY;
            side = 1;
          }
          if (mapY >= 0 && mapY < MAP_H && mapX >= 0 && mapX < MAP_W) {
            hit = MAP[mapY][mapX];
          } else {
            hit = 1;
          }
        }

        const perpDist = Math.max(0.08, side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY);
        zBuffer[col] = perpDist;

        const lineH = Math.floor(H / perpDist);
        const drawStart = Math.max(0, Math.floor(-lineH / 2 + H / 2));
        const drawEnd = Math.min(H, Math.floor(lineH / 2 + H / 2));
        const shade = Math.max(0.16, 1 - perpDist / 12) * (side === 1 ? 0.72 : 1);

        let r = 0, g = 229, b = 255;
        if (hit === 2) { r = 255; g = 61; b = 129; }
        else if (hit === 3) { r = 148; g = 92; b = 255; }

        c.fillStyle = `rgb(${Math.round(r * shade)},${Math.round(g * shade)},${Math.round(b * shade)})`;
        c.fillRect(col * STRIP, drawStart, STRIP, drawEnd - drawStart);
      }

      // Sprites dos drones com oclusão Z-buffer por faixa
      const sorted = drones
        .map((d) => ({ d, distSq: (p.x - d.x) ** 2 + (p.y - d.y) ** 2 }))
        .sort((a, b) => b.distSq - a.distSq);

      const invDet = 1.0 / (p.planeX * p.dirY - p.dirX * p.planeY);
      for (const { d } of sorted) {
        const sx = d.x - p.x;
        const sy = d.y - p.y;
        const tx = invDet * (p.dirY * sx - p.dirX * sy);
        const ty = invDet * (-p.planeY * sx + p.planeX * sy);
        if (ty <= 0.18) continue;

        const screenX = Math.floor((W / 2) * (1 + tx / ty));
        const spriteSize = Math.abs(Math.floor((H / ty) * 0.72));
        const drawY = Math.floor(H / 2 - spriteSize / 2);
        const startX = Math.floor(screenX - spriteSize / 2);
        const endX = Math.floor(screenX + spriteSize / 2);

        for (let x = Math.max(0, startX); x < Math.min(W, endX); x += STRIP) {
          const col = Math.floor(x / STRIP);
          if (ty < zBuffer[col]) {
            const texX = Math.floor(((x - startX) / spriteSize) * 32);
            c.drawImage(droneTex, texX, 0, 1, 32, x, drawY, STRIP, spriteSize);
            if (d.hurt > 0) {
              c.fillStyle = 'rgba(255,255,255,0.45)';
              c.fillRect(x, drawY, STRIP, spriteSize);
            }
          }
        }
      }

      // Mira central + hitmarker
      c.strokeStyle = hitMarker > 0 ? '#ff3d81' : '#00e5ff';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(W / 2 - 9, H / 2); c.lineTo(W / 2 - 3, H / 2);
      c.moveTo(W / 2 + 3, H / 2); c.lineTo(W / 2 + 9, H / 2);
      c.moveTo(W / 2, H / 2 - 9); c.lineTo(W / 2, H / 2 - 3);
      c.moveTo(W / 2, H / 2 + 3); c.lineTo(W / 2, H / 2 + 9);
      c.stroke();

      // Blaster HUD com recuo e clarão de disparo
      const gunY = H - 86 + recoil * 18;
      if (muzzle > 0) {
        c.fillStyle = 'rgba(0, 229, 255, 0.75)';
        c.beginPath();
        c.arc(W / 2, gunY - 8, 22, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = '#1b1836';
      c.strokeStyle = '#00e5ff';
      c.lineWidth = 2;
      c.fillRect(W / 2 - 22, gunY, 44, 86);
      c.strokeRect(W / 2 - 22, gunY, 44, 86);
      c.fillStyle = '#ff3d81';
      c.fillRect(W / 2 - 6, gunY + 10, 12, 34);

      // Minimapa ao vivo no canto superior esquerdo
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
      // Drones no minimapa
      c.fillStyle = '#ffd166';
      for (const d of drones) c.fillRect(12 + d.x * ms, 12 + d.y * ms, 4, 4);
      // Jogador + cone de visão
      c.fillStyle = '#39ff9c';
      c.fillRect(11 + p.x * ms, 11 + p.y * ms, 5, 5);
      c.strokeStyle = '#00e5ff';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(13 + p.x * ms, 13 + p.y * ms);
      c.lineTo(13 + (p.x + p.dirX * 1.8) * ms, 13 + (p.y + p.dirY * 1.8) * ms);
      c.stroke();

      // Flash vermelho ao sofrer dano
      if (damageFlash > 0) {
        c.fillStyle = `rgba(255, 61, 129, ${Math.min(0.45, damageFlash)})`;
        c.fillRect(0, 0, W, H);
      }
    }

    return {
      id: 'raycaster',
      kicker: 'DEMO RAYCASTER 3D • MOTOR DDA',
      title: 'Corredor do Servidor 3D',
      desc: 'Navegue pelo labirinto 3D em tempo real e destrua os drones corrompidos antes que cheguem perto.',
      hint: 'Teclado: W/S anda • A/D ou ←/→ gira • Espaço ou clique atira • Arraste a tela para girar',
      touchLayout: 'fps',
      reset,
      update,
      draw,
      onCanvasClick: () => shootRay(),
      onDragX: (dx) => rotatePlayer(dx * 0.0065),
      onTouchHold(act, pressed) {
        if (act in touchState) touchState[act] = pressed;
      }
    };
  }

  // =========================================================================
  // 7. ORQUESTRADOR DO FLIPERAMA (GAME HOST)
  // =========================================================================
  const GAMES = {
    snake: createSnakeGame(),
    invaders: createInvadersGame(),
    raycaster: createRaycasterGame()
  };

  const overlay = document.getElementById('stage-overlay');
  const ovKicker = document.getElementById('ov-kicker');
  const ovTitle = document.getElementById('ov-title');
  const ovDesc = document.getElementById('ov-desc');
  const ovScoreMsg = document.getElementById('ov-score-msg');
  const btnStart = document.getElementById('btn-start');
  const btnPause = document.getElementById('btn-pause');
  const btnRestart = document.getElementById('btn-restart');
  const statScore = document.getElementById('stat-score');
  const statBest = document.getElementById('stat-best');
  const statExtraLabel = document.getElementById('stat-extra-label');
  const statExtra = document.getElementById('stat-extra');
  const controlsText = document.getElementById('controls-text');
  const touchRoot = document.getElementById('touch-controls');

  const Host = {
    game: GAMES.snake,
    state: 'idle', // 'idle' | 'playing' | 'paused' | 'gameover'
    startedAt: 0,
    lastFrame: performance.now(),

    setStats(score, extraLabel, extraVal) {
      if (statScore) statScore.textContent = String(score);
      if (statExtraLabel) statExtraLabel.textContent = extraLabel;
      if (statExtra) statExtra.textContent = String(extraVal);
      const localBest = Math.max(score, Number(localStorage.getItem(`s21_best_${this.game.id}`) || 0));
      if (statBest) statBest.textContent = String(localBest);
    },

    showOverlay(kicker, title, desc, btnLabel, scoreMsg = '') {
      if (ovKicker) ovKicker.textContent = kicker;
      if (ovTitle) ovTitle.textContent = title;
      if (ovDesc) ovDesc.textContent = desc;
      if (ovScoreMsg) ovScoreMsg.textContent = scoreMsg;
      if (btnStart) btnStart.textContent = btnLabel;
      overlay?.classList.remove('hidden');
    },

    hideOverlay() {
      overlay?.classList.add('hidden');
    },

    selectGame(id) {
      if (!GAMES[id]) return;
      this.game = GAMES[id];
      this.state = 'idle';
      this.game.reset();

      document.querySelectorAll('.game-tab').forEach((t) => {
        const active = t.dataset.game === id;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });

      if (controlsText) controlsText.textContent = this.game.hint;
      if (btnPause) btnPause.textContent = 'Pausar';
      this.setStats(0, 'Status', 'Pronto');
      this.renderTouchControls();
      this.showOverlay(this.game.kicker, this.game.title, this.game.desc, '▶ Iniciar Partida');
      loadRanking(id);
    },

    startGame() {
      this.game.reset();
      this.state = 'playing';
      this.startedAt = performance.now();
      if (btnPause) btnPause.textContent = 'Pausar';
      this.hideOverlay();
    },

    togglePause() {
      if (this.state === 'playing') {
        this.state = 'paused';
        if (btnPause) btnPause.textContent = 'Continuar';
        this.showOverlay(this.game.kicker, 'Jogo Pausado', 'Clique para voltar exatamente de onde parou.', '▶ Continuar');
      } else if (this.state === 'paused') {
        this.state = 'playing';
        if (btnPause) btnPause.textContent = 'Pausar';
        this.hideOverlay();
      }
    },

    async gameOver(finalScore) {
      this.state = 'gameover';
      const elapsed = performance.now() - this.startedAt;
      this.showOverlay(
        this.game.kicker,
        `Fim de Jogo • ${finalScore} pts`,
        'Enviando resultado...',
        '↻ Jogar Novamente'
      );
      const res = await submitScore(this.game.id, finalScore, elapsed);
      if (this.state === 'gameover') {
        if (ovDesc) ovDesc.textContent = this.game.desc;
        if (ovScoreMsg) ovScoreMsg.textContent = res.message;
      }
    },

    onKeyDown(e) {
      if (this.state === 'playing') {
        if (e.code === 'KeyP' || (this.game.id === 'snake' && e.code === 'Space')) {
          this.togglePause();
          return;
        }
        this.game.onKeyDown?.(e);
      } else if (this.state === 'paused' && (e.code === 'KeyP' || e.code === 'Space')) {
        this.togglePause();
      } else if ((this.state === 'idle' || this.state === 'gameover') && e.code === 'Enter') {
        this.startGame();
      }
    },

    renderTouchControls() {
      if (!touchRoot) return;
      touchRoot.textContent = '';

      const makeBtn = (label, act, cls = '', hold = false) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `touch-btn ${cls}`.trim();
        b.textContent = label;
        const down = (e) => {
          e.preventDefault();
          b.classList.add('pressed');
          if (hold) this.game.onTouchHold?.(act, true);
          else this.game.onTouchAction?.(act);
        };
        const up = (e) => {
          e.preventDefault();
          b.classList.remove('pressed');
          if (hold) this.game.onTouchHold?.(act, false);
        };
        b.addEventListener('pointerdown', down);
        b.addEventListener('pointerup', up);
        b.addEventListener('pointerleave', up);
        b.addEventListener('pointercancel', up);
        return b;
      };

      const layout = this.game.touchLayout;
      if (layout === 'dpad') {
        const dpad = document.createElement('div');
        dpad.className = 'pad-cluster pad-dpad';
        const sp1 = document.createElement('span'); sp1.className = 'pad-spacer';
        const sp2 = document.createElement('span'); sp2.className = 'pad-spacer';
        dpad.append(
          sp1, makeBtn('▲', 'up'), sp2,
          makeBtn('◀', 'left'), makeBtn('▼', 'down'), makeBtn('▶', 'right')
        );
        touchRoot.append(dpad);
      } else if (layout === 'shooter') {
        const lr = document.createElement('div');
        lr.className = 'pad-cluster pad-lr';
        lr.append(makeBtn('◀', 'left', '', true), makeBtn('▶', 'right', '', true));
        touchRoot.append(lr, makeBtn('ATIRAR', 'fire', 'fire', true));
      } else if (layout === 'fps') {
        const dpad = document.createElement('div');
        dpad.className = 'pad-cluster pad-dpad';
        const sp1 = document.createElement('span'); sp1.className = 'pad-spacer';
        const sp2 = document.createElement('span'); sp2.className = 'pad-spacer';
        dpad.append(
          sp1, makeBtn('▲', 'up', '', true), sp2,
          makeBtn('↺', 'left', '', true), makeBtn('▼', 'down', '', true), makeBtn('↻', 'right', '', true)
        );
        touchRoot.append(dpad, makeBtn('DISPARAR', 'fire', 'fire', true));
      }
    }
  };

  // Gestos direto no canvas (swipe pro Snake, arrastar/clicar pro Raycaster)
  (() => {
    let startX = null, startY = null, lastX = null, moved = false;
    canvas.addEventListener('pointerdown', (e) => {
      if (Host.state !== 'playing') return;
      startX = lastX = e.clientX;
      startY = e.clientY;
      moved = false;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (startX === null || Host.state !== 'playing') return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) moved = true;
      Host.game.onDragX?.(dx);
    });
    canvas.addEventListener('pointerup', (e) => {
      if (startX === null || Host.state !== 'playing') return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      startX = null;
      if (Math.hypot(dx, dy) > 28) {
        Host.game.onSwipe?.(dx, dy);
      } else if (!moved) {
        Host.game.onCanvasClick?.();
      }
    });
  })();

  document.querySelectorAll('.game-tab').forEach((t) => {
    t.addEventListener('click', () => Host.selectGame(t.dataset.game));
  });

  btnStart?.addEventListener('click', () => {
    if (Host.state === 'paused') Host.togglePause();
    else Host.startGame();
  });
  btnPause?.addEventListener('click', () => Host.togglePause());
  btnRestart?.addEventListener('click', () => Host.startGame());

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && Host.state === 'playing') Host.togglePause();
  });

  // Loop principal a 60 FPS
  function loop(now) {
    const dt = Math.min(0.05, (now - Host.lastFrame) / 1000);
    Host.lastFrame = now;

    if (Host.state === 'playing') {
      Host.game.update(dt, {
        setStats: (s, l, v) => Host.setStats(s, l, v),
        gameOver: (s) => Host.gameOver(s)
      });
      FX.update(dt);
    }

    ctx.save();
    if (FX.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * FX.shake, (Math.random() - 0.5) * FX.shake);
    }
    Host.game.draw(ctx);
    FX.draw(ctx);
    ctx.restore();

    requestAnimationFrame(loop);
  }

  Auth.verify();
  Host.selectGame('snake');
  requestAnimationFrame(loop);
})();