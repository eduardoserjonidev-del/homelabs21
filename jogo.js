(() => {
  'use strict';

  const canvas = document.getElementById('arcade-canvas');
  const ctx = canvas.getContext('2d');
  const stageWrap = document.getElementById('stage-wrap');
  const W = 720;
  const H = 450;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);

  // High-DPI: dobra nitidez mantendo coordenadas lógicas em 720x450
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);

  const ARCADE_VER = '3';
  const AUTH_TOKEN_KEY = 's21_auth_token';
  const AUTH_NICK_KEY = 's21_auth_nick';
  const NICK_REGEX = /^[a-zA-Z0-9_.-]{3,15}$/;
  const MAX_PARTICLES = 150;

  // CSS extra para Tela Cheia (compatível com CSP)
  const fsStyle = document.createElement('style');
  fsStyle.textContent = `
    #stage-wrap:fullscreen {
      width: 100vw; height: 100vh; max-width: none; aspect-ratio: auto;
      border-radius: 0; border: none; display: grid; place-items: center; background: #05040c;
    }
    #stage-wrap:fullscreen #arcade-canvas {
      width: min(100vw, calc(100vh * 1.6)); height: min(100vh, calc(100vw / 1.6));
    }
  `;
  document.head.appendChild(fsStyle);

  // ---------- Catálogo Oficial dos 15 Jogos ----------
  const CATALOG = [
    { id: 'td', name: 'S21+ Tower Defense', genre: 'Estratégia', cat: 'estrategia', ready: true,
      curiosityBadge: 'Targeting & AOE', curiosity: 'Torres calculam distância euclidiana por frame para priorizar o inimigo mais avançado na trilha (First-Target), reduzindo desperdício de dano em ondas densas.' },
    { id: 'survivor', name: 'Kernel Survivor', genre: 'Roguelike', cat: 'acao', ready: true,
      curiosityBadge: 'Steering + Câmera', curiosity: 'O mundo de 1600×1200 é projetado por uma câmera suave com interpolação linear (lerp) e gemas de XP usam atração magnética vetorial quando você se aproxima.' },
    { id: 'snake', name: 'Cyber Snake', genre: 'Clássico', cat: 'reflexo', ready: true,
      curiosityBadge: 'Fila de Inputs', curiosity: 'Usa uma fila de até 2 direções (input buffer) para que virar rápido em duas teclas seguidas nunca cause auto-colisão acidental.' },
    { id: 'invaders', name: 'Packet Invaders', genre: 'Shooter', cat: 'acao', ready: true,
      curiosityBadge: 'Formação Dinâmica', curiosity: 'A velocidade dos invasores escala inversamente à quantidade restante — replicando o comportamento clássico do hardware arcade original de 1978.' },
    { id: 'raycaster', name: 'Demo Raycaster 3D', genre: 'FPS 3D', cat: 'reflexo', ready: true,
      curiosityBadge: 'DDA + Z-Buffer', curiosity: 'Um raio por faixa vertical percorre a matriz 2D usando o algoritmo DDA (Digital Differential Analyzer) e grava a profundidade no Z-Buffer para esconder drones atrás das paredes.' },
    { id: 'tetris', name: 'Stack Overflow', genre: 'Puzzle', cat: 'puzzle', ready: true,
      curiosityBadge: 'SRS Wall Kick', curiosity: 'Rotações perto da borda aplicam deslocamentos de compensação (wall kicks) e a peça fantasma projeta a colisão futura instantaneamente.' },
    { id: 'breaker', name: 'Firewall Breaker', genre: 'Breakout', cat: 'acao', ready: true,
      curiosityBadge: 'Reflexão Angular', curiosity: 'O ângulo de rebote muda conforme o ponto exato onde a bola toca a barra, permitindo mira precisa nas laterais e proteção contra loops horizontais.' },
    { id: 'runner', name: 'Neon Runner', genre: 'Runner', cat: 'reflexo', ready: true,
      curiosityBadge: 'Parallax + Coyote', curiosity: 'Camadas de cidade em velocidades diferentes criam profundidade 2.5D enquanto o Coyote Time dá uma fração de segundo extra para pular com precisão.' },
    { id: 'boss', name: 'Core Boss Rush', genre: 'Bullet Hell', cat: 'acao', ready: true,
      curiosityBadge: 'i-Frames & Padrões', curiosity: 'O dash concede milissegundos de invulnerabilidade (i-frames) e a hitbox real do núcleo tem apenas 5px para desvios cirúrgicos entre projéteis.' },
    { id: 'router', name: 'Packet Router', genre: 'Logística', cat: 'puzzle', ready: false,
      curiosityBadge: 'BFS em Grafos', curiosity: 'A cada giro de peça, uma busca em largura (BFS) verifica em menos de 1ms quais trilhas estão energizadas a partir da fonte.' },
    { id: 'debris', name: 'Bit Debris', genre: 'Asteroids', cat: 'acao', ready: false,
      curiosityBadge: 'Inércia & Wrap', curiosity: 'A nave conserva momento vetorial no espaço sem atrito e faz wrap-around toroidal ao cruzar qualquer borda da tela.' },
    { id: 'hockey', name: 'Cyber Air Hockey', genre: 'Esporte', cat: 'reflexo', ready: false,
      curiosityBadge: 'Colisão Elástica', curiosity: 'O disco soma parte da velocidade do taco ao vetor de impacto, permitindo tacadas anguladas e rebotes realistas nas tabelas.' },
    { id: 'g2048', name: '2048 Overclock', genre: 'Numérico', cat: 'puzzle', ready: false,
      curiosityBadge: 'Potências de 2', curiosity: 'Cada bloco representa memória em potência binária (2¹ até 2¹¹), com interpolação suave de posição para feedback visual imediato.' },
    { id: 'flappy', name: 'Flappy Packet', genre: 'Reflexo', cat: 'reflexo', ready: false,
      curiosityBadge: 'Integração Euler', curiosity: 'Aceleração constante somada a impulsos discretos cria uma curva parabólica previsível e viciante a 60 quadros por segundo.' },
    { id: 'sweeper', name: 'Bug Sweeper', genre: 'Estratégia', cat: 'estrategia', ready: false,
      curiosityBadge: 'Flood Fill', curiosity: 'O primeiro clique sempre é seguro (geração adiada) e células vazias disparam flood-fill recursivo para abrir áreas limpas.' }
  ];

  // ---------- Web Audio Synth (desbloqueio automático + volume calibrado) ----------
  const Sound = (() => {
    let ac = null;
    let enabled = localStorage.getItem('s21_arcade_sound') !== '0';

    function getCtx() {
      if (!enabled) return null;
      if (!ac) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (C) ac = new C();
      }
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
      return ac;
    }

    ['pointerdown', 'keydown'].forEach((ev) => {
      window.addEventListener(ev, () => {
        const a = getCtx();
        if (a && a.state === 'suspended') a.resume().catch(() => {});
      }, { passive: true });
    });

    function tone(freq, dur = 0.08, type = 'square', vol = 0.07, slide = null) {
      const a = getCtx();
      if (!a) return;
      const now = a.currentTime;
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), now + dur);
      gain.gain.setValueAtTime(Math.min(0.28, vol * 2.5), now);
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
        if (enabled) getCtx();
        return enabled;
      },
      click: () => tone(520, 0.04, 'triangle', 0.06, 680),
      place: () => tone(380, 0.07, 'triangle', 0.08, 620),
      eat: () => tone(520, 0.07, 'triangle', 0.09, 880),
      dash: () => tone(620, 0.09, 'sine', 0.09, 280),
      jump: () => tone(300, 0.09, 'triangle', 0.08, 640),
      bonus: () => { tone(660, 0.08, 'sine', 0.09, 1080); setTimeout(() => tone(990, 0.12, 'triangle', 0.08, 1320), 60); },
      levelup: () => { tone(440, 0.09, 'triangle', 0.09, 660); setTimeout(() => tone(660, 0.11, 'triangle', 0.09, 880), 80); setTimeout(() => tone(880, 0.16, 'sine', 0.09, 1320), 170); },
      shoot: () => tone(780, 0.07, 'sawtooth', 0.05, 220),
      laser: () => tone(960, 0.05, 'sine', 0.05, 420),
      freeze: () => tone(680, 0.11, 'sine', 0.06, 1180),
      plasma: () => tone(210, 0.14, 'sawtooth', 0.08, 65),
      hit: () => tone(300, 0.07, 'square', 0.06, 120),
      explode: () => tone(150, 0.2, 'sawtooth', 0.1, 40),
      hurt: () => tone(210, 0.22, 'sawtooth', 0.11, 68),
      gameover: () => {
        tone(340, 0.14, 'sawtooth', 0.08, 250);
        setTimeout(() => tone(240, 0.16, 'sawtooth', 0.08, 170), 130);
        setTimeout(() => tone(160, 0.28, 'sawtooth', 0.09, 70), 270);
      }
    };
  })();

  // ---------- Partículas + Screen Shake configurável ----------
  let shakeEnabled = localStorage.getItem('s21_arcade_shake') !== '0';

  const FX = {
    particles: [],
    shake: 0,
    burst(x, y, color, count = 12, speed = 150) {
      const avail = Math.max(0, MAX_PARTICLES - this.particles.length);
      const n = Math.min(count, avail);
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.3 + Math.random() * 0.7) * speed;
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.28 + Math.random() * 0.34,
          maxLife: 0.62,
          size: 2 + Math.random() * 3,
          color
        });
      }
    },
    addShake(amount) {
      if (!shakeEnabled) return;
      this.shake = Math.min(12, this.shake + amount);
    },
    reset() { this.particles.length = 0; this.shake = 0; },
    update(dt) {
      this.shake = Math.max(0, this.shake - dt * 28);
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.95;
        p.vy *= 0.95;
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

  // ---------- Controles do HUD (Som, Natal, Tremor, Tela Cheia) ----------
  (() => {
    const natalBtn = document.getElementById('natal-toggle');
    let natalOn = localStorage.getItem('s21_natal') !== '0';
    function syncNatal() {
      document.body.classList.toggle('natal-mode', natalOn);
      if (!natalBtn) return;
      natalBtn.classList.toggle('off', !natalOn);
      natalBtn.setAttribute('aria-pressed', String(natalOn));
      natalBtn.textContent = natalOn ? 'natal: on' : 'natal: off';
    }
    natalBtn?.addEventListener('click', () => {
      natalOn = !natalOn;
      localStorage.setItem('s21_natal', natalOn ? '1' : '0');
      syncNatal();
    });
    syncNatal();

    const soundBtn = document.getElementById('sound-toggle');
    function syncSound() {
      if (!soundBtn) return;
      const on = Sound.isEnabled();
      soundBtn.classList.toggle('off', !on);
      soundBtn.setAttribute('aria-pressed', String(on));
      soundBtn.textContent = on ? 'som: on' : 'som: off';
    }
    soundBtn?.addEventListener('click', () => { Sound.toggle(); syncSound(); });
    syncSound();

    // Botão opcional de tremor no HUD
    const hudRight = document.querySelector('.hud-right');
    if (hudRight && !document.getElementById('shake-toggle')) {
      const shBtn = document.createElement('button');
      shBtn.type = 'button';
      shBtn.id = 'shake-toggle';
      shBtn.className = 'hud-pill';
      const syncSh = () => {
        shBtn.classList.toggle('off', !shakeEnabled);
        shBtn.textContent = shakeEnabled ? 'tremor: on' : 'tremor: off';
      };
      shBtn.addEventListener('click', () => {
        shakeEnabled = !shakeEnabled;
        localStorage.setItem('s21_arcade_shake', shakeEnabled ? '1' : '0');
        syncSh();
      });
      syncSh();
      hudRight.insertBefore(shBtn, document.getElementById('hud-user-pill'));
    }

    // Botão Tela Cheia na barra da partida
    const matchActions = document.querySelector('.match-actions');
    if (matchActions && stageWrap && !document.getElementById('btn-fullscreen')) {
      const fsBtn = document.createElement('button');
      fsBtn.type = 'button';
      fsBtn.id = 'btn-fullscreen';
      fsBtn.className = 'btn-sm';
      fsBtn.textContent = '⛶ Tela Cheia';
      fsBtn.addEventListener('click', () => {
        if (!document.fullscreenElement) {
          stageWrap.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      });
      document.addEventListener('fullscreenchange', () => {
        fsBtn.textContent = document.fullscreenElement ? '✕ Sair' : '⛶ Tela Cheia';
      });
      matchActions.appendChild(fsBtn);
    }
  })();

  // ---------- Autenticação Unificada & Ranking (Jogo Atual + Geral) ----------
  let rankMode = 'game'; // 'game' | 'geral'

  const Auth = {
    token: localStorage.getItem(AUTH_TOKEN_KEY) || '',
    nick: localStorage.getItem(AUTH_NICK_KEY) || '',
    mode: 'login',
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
      window.S21Auth?.verify?.();
    },
    syncUI() {
      const logged = Boolean(this.token && this.nick);
      document.getElementById('auth-guest')?.classList.toggle('hidden', logged);
      document.getElementById('auth-profile')?.classList.toggle('hidden', !logged);
      const nickEl = document.getElementById('profile-nick');
      if (nickEl && logged) nickEl.textContent = `@${this.nick}`;
      const hudPill = document.getElementById('hud-user-pill');
      if (hudPill) {
        hudPill.textContent = logged ? `@${this.nick}` : 'Entrar / Conta';
        hudPill.classList.toggle('user-active', logged);
      }
    },
    async verify() {
      if (!this.token) { this.syncUI(); return; }
      try {
        const res = await fetch('/api/arcade/me', {
          headers: { Authorization: `Bearer ${this.token}` },
          cache: 'no-store'
        });
        if (res.status === 401) { this.setSession('', ''); return; }
        if (res.ok) {
          const data = await res.json();
          if (data.nick) this.setSession(this.token, data.nick);
        }
      } catch { /* mantém local */ }
      this.syncUI();
    }
  };

  window.addEventListener('s21-auth-change', (e) => {
    const d = e.detail || {};
    Auth.token = d.token || '';
    Auth.nick = d.nick || '';
    Auth.syncUI();
    if (Host.meta) loadRanking(Host.meta.id, Host.meta.name);
  });

  async function loadRanking(gameId, gameName) {
    const queryJogo = rankMode === 'geral' ? 'geral' : gameId;
    const label = document.getElementById('rank-game-label');
    if (label) label.textContent = rankMode === 'geral' ? 'Ranking Geral • Soma de todos os jogos' : `Ranking • ${gameName || gameId}`;

    document.getElementById('rank-mode-game')?.classList.toggle('active', rankMode === 'game');
    document.getElementById('rank-mode-geral')?.classList.toggle('active', rankMode === 'geral');

    const myPosEl = document.getElementById('rank-my-pos');
    const list = document.getElementById('rank-list');
    if (!list) return;
    list.textContent = '';

    try {
      const headers = Auth.token ? { Authorization: `Bearer ${Auth.token}` } : {};
      const res = await fetch(`/api/arcade/ranking?jogo=${encodeURIComponent(queryJogo)}`, { headers, cache: 'no-store' });
      if (!res.ok) throw new Error();
      const data = await res.json();
      const rows = Array.isArray(data.ranking) ? data.ranking : [];

      if (myPosEl) {
        if (data.minhaPosicao) {
          const extra = data.minhaPosicao.jogos ? ` (${data.minhaPosicao.jogos} jogos)` : '';
          myPosEl.textContent = `Sua posição: #${data.minhaPosicao.pos} • ${data.minhaPosicao.pontos} pts${extra}`;
        } else {
          myPosEl.textContent = Auth.nick ? 'Você ainda não pontuou neste ranking.' : '';
        }
      }

      if (!rows.length) {
        const li = document.createElement('li');
        li.className = 'rank-empty';
        li.textContent = 'Nenhum recorde salvo ainda. Seja o 1º!';
        list.appendChild(li);
        return;
      }

      rows.forEach((row, idx) => {
        const li = document.createElement('li');
        li.className = 'rank-row';
        if (Auth.nick && row.nick === Auth.nick) li.classList.add('me');
        const p = document.createElement('span'); p.className = 'rank-pos'; p.textContent = `#${idx + 1}`;
        const n = document.createElement('span'); n.className = 'rank-nick';
        n.textContent = row.jogos ? `${row.nick} (${row.jogos}j)` : row.nick;
        const pts = document.createElement('span'); pts.className = 'rank-pts'; pts.textContent = `${Number(row.pontos)} pts`;
        li.append(p, n, pts);
        list.appendChild(li);
      });
    } catch {
      if (myPosEl) myPosEl.textContent = '';
      const localBest = Number(localStorage.getItem(`s21_best_${gameId}`) || 0);
      const li = document.createElement('li');
      li.className = 'rank-empty';
      li.textContent = localBest > 0
        ? `Ranking local ativo: seu melhor aqui é ${localBest} pts.`
        : 'Recordes salvos localmente (verifique a conexão com o S21+).';
      list.appendChild(li);
    }
  }

  async function submitScore(gameId, gameName, score, durationMs) {
    const clean = Math.max(0, Math.floor(score));
    const key = `s21_best_${gameId}`;
    const prev = Number(localStorage.getItem(key) || 0);
    if (clean > prev) localStorage.setItem(key, String(clean));

    if (!Auth.token || clean <= 0) {
      loadRanking(gameId, gameName);
      return { message: clean > prev ? 'Novo recorde local salvo!' : 'Entre na sua conta para competir no Ranking Global.' };
    }
    try {
      const res = await fetch('/api/arcade/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Auth.token}` },
        body: JSON.stringify({ jogo: gameId, pontos: clean, duracao_ms: Math.max(1000, Math.round(durationMs)) })
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      loadRanking(gameId, gameName);
      return { message: data.novoRecorde ? 'Novo recorde salvo no Ranking Global!' : 'Pontuação sincronizada.' };
    } catch {
      loadRanking(gameId, gameName);
      return { message: clean > prev ? 'Novo recorde salvo localmente!' : 'Partida finalizada.' };
    }
  }

  // Formulário lateral + Campo de palavra de recuperação + Botões do Ranking
  (() => {
    const tabL = document.getElementById('tab-login');
    const tabR = document.getElementById('tab-register');
    const form = document.getElementById('auth-form');
    const nickIn = document.getElementById('input-nick');
    const passIn = document.getElementById('input-pass');
    const msgEl = document.getElementById('auth-msg');
    const subBtn = document.getElementById('auth-submit');

    // Injeta o campo de palavra de recuperação (visível ao escolher "Criar conta")
    let recWrap = document.getElementById('rec-field-wrap');
    let recIn = document.getElementById('input-rec');
    if (form && !recWrap) {
      recWrap = document.createElement('div');
      recWrap.id = 'rec-field-wrap';
      recWrap.className = 'field';
      recWrap.style.display = 'none';
      recWrap.innerHTML = '<label for="input-rec"><span>Palavra de recuperação</span><span>4 a 24 chars</span></label><input type="text" id="input-rec" maxlength="24" placeholder="ex: nome do pet ou jogo" />';
      form.insertBefore(recWrap, msgEl);
      recIn = recWrap.querySelector('#input-rec');
    }

    const setMsg = (t, c = '') => { if (msgEl) { msgEl.textContent = t; msgEl.className = `auth-msg ${c}`.trim(); } };
    const setMode = (m) => {
      Auth.mode = m;
      tabL?.classList.toggle('active', m === 'login');
      tabR?.classList.toggle('active', m === 'register');
      if (recWrap) recWrap.style.display = m === 'register' ? 'block' : 'none';
      if (subBtn) subBtn.textContent = m === 'login' ? 'Entrar na conta' : 'Criar conta no S21+';
      setMsg('');
    };
    tabL?.addEventListener('click', () => setMode('login'));
    tabR?.addEventListener('click', () => setMode('register'));

    document.getElementById('btn-open-recover')?.addEventListener('click', () => {
      if (window.S21Auth) window.S21Auth.open('recover');
      else setMsg('Recarregue a página (Ctrl+Shift+R) para abrir a recuperação.', 'err');
    });

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nick = (nickIn?.value || '').trim();
      const senha = passIn?.value || '';
      const recuperacao = (recIn?.value || '').trim();

      if (!NICK_REGEX.test(nick)) { setMsg('Nick: 3 a 15 chars (letras, números, _, -, .).', 'err'); return; }
      if (senha.length < 4 || senha.length > 8) { setMsg('Senha deve ter 4 a 8 caracteres.', 'err'); return; }
      if (Auth.mode === 'register' && recuperacao.length < 4) {
        setMsg('Palavra de recuperação: mínimo 4 caracteres.', 'err'); return;
      }

      setMsg('Conectando ao S21+...');
      const payload = Auth.mode === 'register' ? { nick, senha, recuperacao } : { nick, senha };
      try {
        const res = await fetch(Auth.mode === 'register' ? '/api/arcade/register' : '/api/arcade/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { setMsg(data.erro || `Erro HTTP ${res.status}`, 'err'); return; }
        Auth.setSession(data.token, data.nick);
        if (passIn) passIn.value = '';
        if (recIn) recIn.value = '';
        setMsg(`Logado como ${data.nick}!`, 'ok');
        if (Host.meta) loadRanking(Host.meta.id, Host.meta.name);
      } catch {
        setMsg('Erro de conexão com o servidor S21+.', 'err');
      }
    });

    document.getElementById('btn-logout')?.addEventListener('click', () => {
      if (Auth.token) {
        fetch('/api/arcade/logout', { method: 'POST', headers: { Authorization: `Bearer ${Auth.token}` } }).catch(() => {});
      }
      Auth.setSession('', '');
      if (Host.meta) loadRanking(Host.meta.id, Host.meta.name);
    });

    document.getElementById('btn-refresh-rank')?.addEventListener('click', () => {
      if (Host.meta) loadRanking(Host.meta.id, Host.meta.name);
    });
    document.getElementById('rank-mode-game')?.addEventListener('click', () => {
      rankMode = 'game';
      if (Host.meta) loadRanking(Host.meta.id, Host.meta.name);
    });
    document.getElementById('rank-mode-geral')?.addEventListener('click', () => {
      rankMode = 'geral';
      if (Host.meta) loadRanking(Host.meta.id, Host.meta.name);
    });
  })();

  // ---------- Entradas (Teclado + Ponteiro em 720x450) ----------
  const Keys = Object.create(null);
  const Pointer = { x: W / 2, y: H / 2, down: false, startX: 0, startY: 0 };

  function mapCanvasCoords(e) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return { x: W / 2, y: H / 2 };
    return {
      x: ((e.clientX - r.left) / r.width) * W,
      y: ((e.clientY - r.top) / r.height) * H
    };
  }

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key)) e.preventDefault();
    Keys[e.code] = true;
    Keys[e.key.toLowerCase()] = true;
    Host.onKeyDown(e);
  });
  window.addEventListener('keyup', (e) => {
    Keys[e.code] = false;
    Keys[e.key.toLowerCase()] = false;
  });

  // ---------- Motor Modular + Lazy-Loader + Error Boundary ----------
  const registry = new Map();
  const loadingPromises = new Map();

  const overlay = document.getElementById('stage-overlay');
  const ovKicker = document.getElementById('ov-kicker');
  const ovTitle = document.getElementById('ov-title');
  const ovDesc = document.getElementById('ov-desc');
  const ovScoreMsg = document.getElementById('ov-score-msg');
  const btnStart = document.getElementById('btn-start');
  const btnPause = document.getElementById('btn-pause');
  const btnRestart = document.getElementById('btn-restart');
  const toolbarEl = document.getElementById('game-toolbar');
  const touchRoot = document.getElementById('touch-controls');
  const toastEl = document.getElementById('stage-toast');
  let toastTimer = null;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1800);
  }

  function loadModule(id) {
    if (registry.has(id)) return Promise.resolve(registry.get(id));
    if (loadingPromises.has(id)) return loadingPromises.get(id);

    const p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `games/${id}.js?v=${ARCADE_VER}`;
      s.async = true;
      s.onload = () => {
        if (registry.has(id)) resolve(registry.get(id));
        else reject(new Error(`Módulo games/${id}.js não registrou o jogo.`));
      };
      s.onerror = () => reject(new Error(`Arquivo games/${id}.js ainda não instalado.`));
      document.head.appendChild(s);
    });
    loadingPromises.set(id, p);
    p.catch(() => loadingPromises.delete(id));
    return p;
  }

  const Host = {
    meta: null,
    game: null,
    state: 'idle', // 'idle' | 'loading' | 'playing' | 'paused' | 'resuming' | 'gameover' | 'error'
    resumeTimer: 0,
    startedAt: 0,
    lastFrame: performance.now(),
    fpsFrames: 0,
    fpsAcc: 0,

    makeApi() {
      return {
        W, H, Keys, Pointer, Sound, FX,
        setStats: (score, label, val) => this.setStats(score, label, val),
        setToolbar: (items) => this.renderToolbar(items),
        showToast,
        gameOver: (score, customMsg) => this.gameOver(score, customMsg)
      };
    },

    safeCall(fn, label) {
      if (typeof fn !== 'function') return;
      try {
        fn();
      } catch (err) {
        console.error(`[S21Arcade] Falha isolada (${label}):`, err);
        this.state = 'error';
        this.showOverlay(
          'PROTEÇÃO ANTI-CRASH',
          'Falha isolada neste módulo',
          `O erro foi contido com segurança (${err?.message || 'erro desconhecido'}). Os outros jogos continuam funcionando.`,
          '↻ Reiniciar Jogo'
        );
      }
    },

    setStats(score, extraLabel, extraVal) {
      const sEl = document.getElementById('stat-score');
      const bEl = document.getElementById('stat-best');
      const lEl = document.getElementById('stat-extra-label');
      const vEl = document.getElementById('stat-extra');
      if (sEl) sEl.textContent = String(Math.floor(score));
      if (lEl && extraLabel) lEl.textContent = extraLabel;
      if (vEl && extraVal !== undefined) vEl.textContent = String(extraVal);
      if (bEl && this.meta) {
        const best = Math.max(Math.floor(score), Number(localStorage.getItem(`s21_best_${this.meta.id}`) || 0));
        bEl.textContent = String(best);
      }
    },

    showOverlay(kicker, title, desc, btnLabel, scoreMsg = '') {
      if (ovKicker) ovKicker.textContent = kicker;
      if (ovTitle) ovTitle.textContent = title;
      if (ovDesc) ovDesc.textContent = desc;
      if (ovScoreMsg) ovScoreMsg.textContent = scoreMsg;
      if (btnStart) {
        btnStart.textContent = btnLabel;
        btnStart.style.display = btnLabel ? 'inline-block' : 'none';
      }
      overlay?.classList.remove('hidden');
    },

    hideOverlay() { overlay?.classList.add('hidden'); },

    renderToolbar(items = []) {
      if (!toolbarEl) return;
      toolbarEl.textContent = '';
      for (const it of items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn-sm ${it.active ? 'active' : ''} ${it.variant || ''}`.trim();
        b.textContent = it.label;
        b.disabled = Boolean(it.disabled);
        b.addEventListener('click', () => {
          Sound.click();
          this.safeCall(() => it.onClick?.(), 'toolbar');
        });
        toolbarEl.appendChild(b);
      }
    },

    renderTouchControls(layout) {
      if (!touchRoot) return;
      touchRoot.textContent = '';
      if (!layout || layout === 'canvas') return;

      const makeBtn = (label, act, cls = '', hold = false) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `touch-btn ${cls}`.trim();
        b.textContent = label;
        const down = (e) => {
          e.preventDefault();
          b.classList.add('pressed');
          this.safeCall(() => hold ? this.game?.onTouchHold?.(act, true) : this.game?.onTouchAction?.(act), 'touch');
        };
        const up = (e) => {
          e.preventDefault();
          b.classList.remove('pressed');
          if (hold) this.safeCall(() => this.game?.onTouchHold?.(act, false), 'touch');
        };
        b.addEventListener('pointerdown', down);
        b.addEventListener('pointerup', up);
        b.addEventListener('pointerleave', up);
        b.addEventListener('pointercancel', up);
        return b;
      };

      if (layout === 'dpad') {
        const d = document.createElement('div'); d.className = 'pad-cluster pad-dpad';
        const s1 = document.createElement('span'); s1.className = 'pad-spacer';
        const s2 = document.createElement('span'); s2.className = 'pad-spacer';
        d.append(s1, makeBtn('▲', 'up'), s2, makeBtn('◀', 'left'), makeBtn('▼', 'down'), makeBtn('▶', 'right'));
        touchRoot.append(d);
      } else if (layout === 'shooter') {
        const lr = document.createElement('div'); lr.className = 'pad-cluster pad-lr';
        lr.append(makeBtn('◀', 'left', '', true), makeBtn('▶', 'right', '', true));
        touchRoot.append(lr, makeBtn('ATIRAR', 'fire', 'fire', true));
      } else if (layout === 'fps') {
        const d = document.createElement('div'); d.className = 'pad-cluster pad-dpad';
        const s1 = document.createElement('span'); s1.className = 'pad-spacer';
        const s2 = document.createElement('span'); s2.className = 'pad-spacer';
        d.append(s1, makeBtn('▲', 'up', '', true), s2, makeBtn('↺', 'left', '', true), makeBtn('▼', 'down', '', true), makeBtn('↻', 'right', '', true));
        touchRoot.append(d, makeBtn('DISPARAR', 'fire', 'fire', true));
      } else if (layout === 'runner') {
        touchRoot.append(makeBtn('⬇ DESLIZAR', 'slide', '', true), makeBtn('⬆ PULAR', 'jump', 'fire', false));
      } else if (layout === 'boss') {
        touchRoot.append(makeBtn('⚡ DASH (i-Frame)', 'dash', 'fire', false));
      }
    },

    async selectGame(id) {
      const meta = CATALOG.find((g) => g.id === id);
      if (!meta) return;

      if (this.game?.destroy) this.safeCall(() => this.game.destroy(), 'destroy');
      this.game = null;
      this.meta = meta;
      this.state = 'loading';
      FX.reset();
      this.renderToolbar([]);
      this.renderTouchControls(null);

      document.querySelectorAll('.game-card').forEach((c) => c.classList.toggle('active', c.dataset.game === id));
      const cBadge = document.getElementById('curiosity-badge');
      const cText = document.getElementById('curiosity-text');
      if (cBadge) cBadge.textContent = meta.curiosityBadge;
      if (cText) cText.textContent = meta.curiosity;

      this.setStats(0, 'Status', 'Carregando...');
      loadRanking(meta.id, meta.name);
      this.showOverlay(meta.genre.toUpperCase(), meta.name, 'Carregando módulo isolado...', '');

      try {
        const factory = await loadModule(meta.id);
        if (this.meta?.id !== id) return;
        const api = this.makeApi();
        this.game = factory(api);
        this.safeCall(() => this.game.reset(api), 'reset');
        this.state = 'idle';
        const hintEl = document.getElementById('controls-text');
        if (hintEl) hintEl.textContent = this.game.hint || 'Mouse / Toque / Teclado';
        this.renderTouchControls(this.game.touchLayout);
        this.setStats(0, 'Status', 'Pronto');
        this.showOverlay(this.game.kicker || meta.genre.toUpperCase(), this.game.title || meta.name, this.game.desc || '', '▶ Iniciar Partida');
      } catch {
        if (this.meta?.id !== id) return;
        this.state = 'idle';
        this.showOverlay(
          'PRÓXIMO LOTE',
          meta.name,
          `Módulo games/${meta.id}.js reservado para os Lotes 4 e 5. Escolha qualquer um dos 9 jogos com luz verde acima!`,
          ''
        );
      }
    },

    startGame() {
      if (!this.game) return;
      FX.reset();
      const api = this.makeApi();
      this.safeCall(() => this.game.reset(api), 'reset');
      if (this.state === 'error') return;
      this.state = 'playing';
      this.startedAt = performance.now();
      if (btnPause) btnPause.textContent = 'Pausar';
      this.hideOverlay();
    },

    togglePause() {
      if (this.state === 'playing') {
        this.state = 'paused';
        if (btnPause) btnPause.textContent = 'Continuar';
        this.showOverlay(this.game?.kicker || 'PAUSA', 'Jogo Pausado', 'Ao continuar haverá contagem 3-2-1 para você se posicionar.', '▶ Continuar');
      } else if (this.state === 'paused') {
        this.state = 'resuming';
        this.resumeTimer = 1.65;
        if (btnPause) btnPause.textContent = 'Pausar';
        this.hideOverlay();
        Sound.click();
      }
    },

    async gameOver(finalScore, customDesc = '') {
      if (this.state !== 'playing') return;
      this.state = 'gameover';
      const elapsed = performance.now() - this.startedAt;
      this.showOverlay(
        this.game?.kicker || 'FIM DE JOGO',
        `Fim de Jogo • ${Math.floor(finalScore)} pts`,
        customDesc || this.game?.desc || '',
        '↻ Jogar Novamente',
        'Registrando resultado...'
      );
      const res = await submitScore(this.meta.id, this.meta.name, finalScore, elapsed);
      if (this.state === 'gameover' && ovScoreMsg) {
        ovScoreMsg.textContent = res.message;
      }
    },

    onKeyDown(e) {
      if (!this.game) return;
      if (this.state === 'playing') {
        if (e.code === 'KeyP') { this.togglePause(); return; }
        this.safeCall(() => this.game.onKeyDown?.(e, this.makeApi()), 'keydown');
      } else if (this.state === 'paused' && e.code === 'KeyP') {
        this.togglePause();
      } else if ((this.state === 'idle' || this.state === 'gameover') && e.code === 'Enter') {
        this.startGame();
      }
    }
  };

  canvas.addEventListener('pointerdown', (e) => {
    const pos = mapCanvasCoords(e);
    Pointer.x = pos.x; Pointer.y = pos.y;
    Pointer.startX = pos.x; Pointer.startY = pos.y;
    Pointer.down = true;
    if (Host.state === 'playing') {
      Host.safeCall(() => Host.game?.onPointerDown?.(pos.x, pos.y, e, Host.makeApi()), 'pointerdown');
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const pos = mapCanvasCoords(e);
    const dx = pos.x - Pointer.x;
    const dy = pos.y - Pointer.y;
    Pointer.x = pos.x; Pointer.y = pos.y;
    if (Host.state === 'playing') {
      Host.safeCall(() => Host.game?.onPointerMove?.(pos.x, pos.y, dx, dy, Pointer.down, Host.makeApi()), 'pointermove');
    }
  });
  window.addEventListener('pointerup', (e) => {
    if (!Pointer.down) return;
    Pointer.down = false;
    const pos = mapCanvasCoords(e);
    const dx = pos.x - Pointer.startX;
    const dy = pos.y - Pointer.startY;
    if (Host.state === 'playing') {
      Host.safeCall(() => Host.game?.onPointerUp?.(pos.x, pos.y, dx, dy, Host.makeApi()), 'pointerup');
    }
  });

  function renderCatalog(cat = 'all') {
    const grid = document.getElementById('catalog-grid');
    if (!grid) return;
    grid.textContent = '';
    const filtered = cat === 'all' ? CATALOG : CATALOG.filter((g) => g.cat === cat);
    for (const g of filtered) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.game = g.id;
      btn.className = `game-card ${g.ready ? '' : 'soon'} ${Host.meta?.id === g.id ? 'active' : ''}`.trim();

      const top = document.createElement('div'); top.className = 'gc-top';
      const genre = document.createElement('span'); genre.className = 'gc-genre';
      genre.textContent = g.ready ? g.genre : `${g.genre} • em breve`;
      const dot = document.createElement('i'); dot.className = 'gc-dot';
      top.append(genre, dot);

      const name = document.createElement('span'); name.className = 'gc-name'; name.textContent = g.name;
      btn.append(top, name);
      btn.addEventListener('click', () => { Sound.click(); Host.selectGame(g.id); });
      grid.appendChild(btn);
    }
  }

  document.getElementById('cat-filters')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.cat-btn');
    if (!btn) return;
    document.querySelectorAll('.cat-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderCatalog(btn.dataset.cat);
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

  window.S21Arcade = {
    register(id, factory) {
      registry.set(id, factory);
      const item = CATALOG.find((g) => g.id === id);
      if (item) item.ready = true;
    }
  };

  // Loop principal High-DPI com contagem regressiva ao despausar
  const fpsEl = document.getElementById('fps-indicator');
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - Host.lastFrame) / 1000));
    Host.lastFrame = now;

    Host.fpsFrames++;
    Host.fpsAcc += dt;
    if (Host.fpsAcc >= 0.8) {
      if (fpsEl) fpsEl.textContent = `${Math.round(Host.fpsFrames / Host.fpsAcc)} FPS • High-DPI`;
      Host.fpsFrames = 0;
      Host.fpsAcc = 0;
    }

    if (Host.game && Host.state === 'playing') {
      const api = Host.makeApi();
      Host.safeCall(() => Host.game.update(dt, api), 'update');
      FX.update(dt);
    } else if (Host.state === 'resuming') {
      Host.resumeTimer -= dt;
      if (Host.resumeTimer <= 0) {
        Host.state = 'playing';
        Sound.bonus();
      }
    }

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.save();
    if (FX.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * FX.shake, (Math.random() - 0.5) * FX.shake);
    }
    if (Host.game && Host.state !== 'error') {
      Host.safeCall(() => Host.game.draw(ctx, Host.makeApi()), 'draw');
      FX.draw(ctx);
    } else {
      ctx.fillStyle = '#070611';
      ctx.fillRect(0, 0, W, H);
    }

    if (Host.state === 'resuming') {
      ctx.fillStyle = 'rgba(9, 8, 20, 0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#00e5ff';
      ctx.font = 'bold 64px Space Grotesk, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(Math.max(1, Math.ceil(Host.resumeTimer / 0.55))), W / 2, H / 2 + 20);
    }
    ctx.restore();

    requestAnimationFrame(loop);
  }

  Auth.verify();
  renderCatalog('all');
  Host.selectGame('td');
  requestAnimationFrame(loop);
})();
