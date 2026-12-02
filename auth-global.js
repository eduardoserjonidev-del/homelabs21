(() => {
  'use strict';
  if (window.S21Auth) return;

  const TOKEN_KEY = 's21_auth_token';
  const NICK_KEY = 's21_auth_nick';
  const NICK_RE = /^[a-zA-Z0-9_.-]{3,15}$/;

  // Intercepta fetch para /api/chat e envia o token automaticamente ao s21-bot
  const origFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('/api/chat')) {
      const tk = localStorage.getItem(TOKEN_KEY);
      if (tk) {
        const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
        if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${tk}`);
        init = { ...init, headers };
      }
    }
    return origFetch(input, init);
  };

  // Estilos isolados do widget de conta (compatível com CSP style-src 'unsafe-inline')
  const style = document.createElement('style');
  style.textContent = `
    .s21a-fab{position:fixed;right:16px;bottom:16px;z-index:9990;display:inline-flex;align-items:center;gap:7px;
      font:600 12px 'JetBrains Mono',monospace;color:#f4f3ff;background:rgba(16,14,34,.92);
      border:1px solid #433c80;border-radius:99px;padding:9px 14px;cursor:pointer;
      box-shadow:0 8px 26px rgba(4,3,12,.72);backdrop-filter:blur(10px);transition:all .18s ease}
    .s21a-fab:hover{border-color:#00e5ff;transform:translateY(-1px)}
    .s21a-fab.logged{border-color:rgba(57,255,156,.6);color:#39ff9c}
    .s21a-dot{width:8px;height:8px;border-radius:50%;background:#ff3d81}
    .s21a-fab.logged .s21a-dot{background:#39ff9c;box-shadow:0 0 8px #39ff9c}
    .s21a-backdrop{position:fixed;inset:0;z-index:9998;display:none;place-items:center;padding:16px;
      background:rgba(7,6,17,.8);backdrop-filter:blur(8px)}
    .s21a-backdrop.open{display:grid}
    .s21a-modal{width:100%;max-width:410px;background:#141229;color:#f4f3ff;border:1px solid #433c80;
      border-radius:16px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.75);
      font-family:'Plus Jakarta Sans',system-ui,sans-serif}
    .s21a-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
    .s21a-title{font:700 17px 'Space Grotesk',sans-serif;color:#f4f3ff}
    .s21a-close{background:#1c1838;color:#a6a1c8;border:1px solid #28244d;border-radius:7px;
      padding:4px 10px;cursor:pointer;font:600 12px monospace}
    .s21a-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:14px}
    .s21a-tab{font:600 11px 'JetBrains Mono',monospace;padding:8px 6px;border-radius:8px;
      background:#0f0d20;color:#a6a1c8;border:1px solid #28244d;cursor:pointer}
    .s21a-tab.active{background:#00e5ff;color:#090814;border-color:#00e5ff}
    .s21a-form{display:flex;flex-direction:column;gap:10px}
    .s21a-field label{display:flex;justify-content:space-between;font:500 11px 'JetBrains Mono',monospace;
      color:#a6a1c8;margin-bottom:4px}
    .s21a-field input{width:100%;padding:9px 11px;border-radius:8px;background:#080713;
      border:1px solid #433c80;color:#f4f3ff;font:500 13px 'JetBrains Mono',monospace;outline:none}
    .s21a-field input:focus{border-color:#00e5ff}
    .s21a-btn{margin-top:4px;padding:10px;border-radius:9px;border:1px solid #00e5ff;cursor:pointer;
      background:linear-gradient(90deg,rgba(0,229,255,.22),rgba(255,61,129,.22));
      color:#f4f3ff;font:600 13px 'JetBrains Mono',monospace}
    .s21a-btn.danger{border-color:#ff3d81;background:rgba(255,61,129,.15)}
    .s21a-msg{min-height:18px;font:500 12px 'JetBrains Mono',monospace;color:#ffd166}
    .s21a-msg.err{color:#ff3d81}
    .s21a-msg.ok{color:#39ff9c}
    .s21a-note{font-size:12px;color:#a6a1c8;line-height:1.5;margin-bottom:10px}
    .s21a-stat{display:flex;justify-content:space-between;padding:8px 10px;border-radius:8px;
      background:#0f0d20;border:1px solid #28244d;font:500 12px 'JetBrains Mono',monospace;margin-bottom:10px}
    .s21a-hide{display:none!important}
  `;
  document.head.appendChild(style);

  // Botão flutuante (omitido em jogo.html onde já existe #hud-user-pill clicável)
  const existingPill = document.getElementById('hud-user-pill');
  let fab = null;
  if (!existingPill) {
    fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 's21a-fab';
    fab.innerHTML = '<i class="s21a-dot"></i><span id="s21a-fab-txt">Conta S21+</span>';
    document.body.appendChild(fab);
  }

  // Modal unificado
  const backdrop = document.createElement('div');
  backdrop.className = 's21a-backdrop';
  backdrop.innerHTML = `
    <div class="s21a-modal" role="dialog" aria-modal="true" aria-label="Conta Homelab S21+">
      <div class="s21a-head">
        <span class="s21a-title">Identidade Homelab S21+</span>
        <button type="button" class="s21a-close" id="s21a-close">✕</button>
      </div>
      <div id="s21a-guest-view">
        <p class="s21a-note">Sua conta vale em todo o site: salva seu ranking nos 15 jogos e faz o <strong>s21-bot</strong> saber seu nome.</p>
        <div class="s21a-tabs">
          <button type="button" class="s21a-tab active" data-mode="login">Entrar</button>
          <button type="button" class="s21a-tab" data-mode="register">Criar</button>
          <button type="button" class="s21a-tab" data-mode="recover">Recuperar</button>
        </div>
        <form class="s21a-form" id="s21a-form" autocomplete="off" novalidate>
          <div class="s21a-field">
            <label><span>Nick</span><span>3–15 chars</span></label>
            <input id="s21a-nick" maxlength="15" placeholder="ex: CyberEdu_21" required />
          </div>
          <div class="s21a-field" id="s21a-pass-wrap">
            <label><span id="s21a-pass-lbl">Senha</span><span>4–8 chars</span></label>
            <input id="s21a-pass" type="password" maxlength="8" placeholder="4 a 8 caracteres" required />
          </div>
          <div class="s21a-field s21a-hide" id="s21a-rec-wrap">
            <label><span id="s21a-rec-lbl">Palavra de recuperação</span><span>4–24 chars</span></label>
            <input id="s21a-rec" type="text" maxlength="24" placeholder="ex: nome do pet ou jogo" />
          </div>
          <div class="s21a-msg" id="s21a-msg"></div>
          <button type="submit" class="s21a-btn" id="s21a-submit">Entrar na conta</button>
        </form>
      </div>
      <div id="s21a-user-view" class="s21a-hide">
        <div class="s21a-stat"><span>Conectado como</span><strong id="s21a-me-nick" style="color:#39ff9c">@user</strong></div>
        <div class="s21a-stat"><span>Pontuação Geral</span><strong id="s21a-me-pts" style="color:#00e5ff">0 pts</strong></div>
        <p class="s21a-note" id="s21a-rec-status"></p>
        <form class="s21a-form" id="s21a-setrec-form" autocomplete="off" novalidate>
          <div class="s21a-field">
            <label><span>Definir/trocar palavra de recuperação</span><span>4–24 chars</span></label>
            <input id="s21a-new-rec" maxlength="24" placeholder="Nova palavra secreta" />
          </div>
          <div class="s21a-field">
            <label><span>Confirme sua senha atual</span><span>4–8 chars</span></label>
            <input id="s21a-cur-pass" type="password" maxlength="8" placeholder="Senha atual" />
          </div>
          <div class="s21a-msg" id="s21a-umsg"></div>
          <button type="submit" class="s21a-btn">Salvar palavra de recuperação</button>
          <button type="button" class="s21a-btn danger" id="s21a-logout">Sair da conta</button>
        </form>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  let mode = 'login';
  const state = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    nick: localStorage.getItem(NICK_KEY) || '',
    totalPontos: 0,
    temRecuperacao: false
  };

  function emitChange() {
    window.dispatchEvent(new CustomEvent('s21-auth-change', { detail: { ...state } }));
  }

  function setSession(token, nick) {
    state.token = token || '';
    state.nick = nick || '';
    if (state.token && state.nick) {
      localStorage.setItem(TOKEN_KEY, state.token);
      localStorage.setItem(NICK_KEY, state.nick);
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(NICK_KEY);
    }
    syncUI();
    emitChange();
  }

  function syncUI() {
    const logged = Boolean(state.token && state.nick);
    if (fab) {
      fab.classList.toggle('logged', logged);
      const t = fab.querySelector('#s21a-fab-txt');
      if (t) t.textContent = logged ? `@${state.nick}` : 'Entrar / Conta';
    }
    if (existingPill) {
      existingPill.textContent = logged ? `@${state.nick}` : 'Entrar / Conta';
      existingPill.classList.toggle('user-active', logged);
    }
    document.getElementById('s21a-guest-view')?.classList.toggle('s21a-hide', logged);
    document.getElementById('s21a-user-view')?.classList.toggle('s21a-hide', !logged);
    const mn = document.getElementById('s21a-me-nick');
    if (mn && logged) mn.textContent = `@${state.nick}`;
    const mp = document.getElementById('s21a-me-pts');
    if (mp) mp.textContent = `${state.totalPontos} pts`;
    const rs = document.getElementById('s21a-rec-status');
    if (rs) {
      rs.textContent = state.temRecuperacao
        ? 'Recuperação de senha configurada. O s21-bot reconhece seu nick automaticamente.'
        : 'Aviso: cadastre abaixo uma palavra de recuperação caso esqueça sua senha.';
    }
  }

  function setMode(m) {
    mode = m;
    backdrop.querySelectorAll('.s21a-tab').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
    const recWrap = document.getElementById('s21a-rec-wrap');
    const passLbl = document.getElementById('s21a-pass-lbl');
    const recLbl = document.getElementById('s21a-rec-lbl');
    const sub = document.getElementById('s21a-submit');
    const msg = document.getElementById('s21a-msg');
    if (msg) msg.textContent = '';

    recWrap?.classList.toggle('s21a-hide', m === 'login');
    if (passLbl) passLbl.textContent = m === 'recover' ? 'Nova senha' : 'Senha';
    if (recLbl) recLbl.textContent = m === 'recover' ? 'Sua palavra de recuperação' : 'Palavra de recuperação (anote)';
    if (sub) {
      sub.textContent = m === 'login' ? 'Entrar na conta'
        : m === 'register' ? 'Criar conta no S21+' : 'Redefinir senha e entrar';
    }
  }

  async function verify() {
    if (!state.token) { syncUI(); return; }
    try {
      const r = await origFetch('/api/arcade/me', {
        headers: { Authorization: `Bearer ${state.token}` },
        cache: 'no-store'
      });
      if (r.status === 401) { setSession('', ''); return; }
      if (r.ok) {
        const d = await r.json();
        state.totalPontos = Number(d.totalPontos || 0);
        state.temRecuperacao = Boolean(d.temRecuperacao);
        if (d.nick) state.nick = d.nick;
      }
    } catch { /* mantém estado local */ }
    syncUI();
  }

  function open(startMode = 'login') {
    if (!state.token) setMode(startMode);
    verify();
    backdrop.classList.add('open');
  }

  function close() { backdrop.classList.remove('open'); }

  fab?.addEventListener('click', () => open('login'));
  existingPill?.addEventListener('click', () => open('login'));
  document.getElementById('s21a-close')?.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  backdrop.querySelectorAll('.s21a-tab').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

  document.getElementById('s21a-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nick = (document.getElementById('s21a-nick')?.value || '').trim();
    const senha = document.getElementById('s21a-pass')?.value || '';
    const rec = (document.getElementById('s21a-rec')?.value || '').trim();
    const msg = document.getElementById('s21a-msg');
    const setM = (t, c = '') => { if (msg) { msg.textContent = t; msg.className = `s21a-msg ${c}`.trim(); } };

    if (!NICK_RE.test(nick)) return setM('Nick: 3 a 15 chars (letras, números, _, -, .).', 'err');
    if (senha.length < 4 || senha.length > 8) return setM('Senha deve ter 4 a 8 caracteres.', 'err');
    if (mode !== 'login' && rec.length < 4) return setM('Palavra de recuperação: mínimo 4 caracteres.', 'err');

    setM('Comunicando com o S21+...');
    const url = mode === 'login' ? '/api/arcade/login'
      : mode === 'register' ? '/api/arcade/register' : '/api/arcade/recover';
    const body = mode === 'login' ? { nick, senha }
      : mode === 'register' ? { nick, senha, recuperacao: rec }
      : { nick, recuperacao: rec, nova_senha: senha };

    try {
      const r = await origFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setM(d.erro || `Erro HTTP ${r.status}`, 'err');
      state.temRecuperacao = mode !== 'login' ? true : Boolean(d.temRecuperacao);
      setSession(d.token, d.nick);
      document.getElementById('s21a-pass').value = '';
      setM(mode === 'recover' ? 'Senha redefinida!' : `Bem-vindo, ${d.nick}!`, 'ok');
      setTimeout(close, 600);
    } catch {
      setM('Servidor indisponível no momento.', 'err');
    }
  });

  document.getElementById('s21a-setrec-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rec = (document.getElementById('s21a-new-rec')?.value || '').trim();
    const senha = document.getElementById('s21a-cur-pass')?.value || '';
    const msg = document.getElementById('s21a-umsg');
    const setM = (t, c = '') => { if (msg) { msg.textContent = t; msg.className = `s21a-msg ${c}`.trim(); } };
    if (rec.length < 4) return setM('Mínimo 4 caracteres na palavra de recuperação.', 'err');
    if (senha.length < 4) return setM('Informe sua senha atual.', 'err');
    try {
      const r = await origFetch('/api/arcade/set-recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.token}` },
        body: JSON.stringify({ senha_atual: senha, recuperacao: rec })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setM(d.erro || 'Falha ao salvar.', 'err');
      state.temRecuperacao = true;
      document.getElementById('s21a-new-rec').value = '';
      document.getElementById('s21a-cur-pass').value = '';
      syncUI();
      setM('Palavra de recuperação salva!', 'ok');
    } catch {
      setM('Erro de conexão.', 'err');
    }
  });

  document.getElementById('s21a-logout')?.addEventListener('click', () => {
    if (state.token) {
      origFetch('/api/arcade/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${state.token}` }
      }).catch(() => {});
    }
    setSession('', '');
    close();
  });

  window.S21Auth = { open, close, verify, getNick: () => state.nick, getToken: () => state.token };
  verify();
})();
