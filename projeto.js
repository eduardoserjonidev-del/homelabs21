// ---------- Utilitário: Typewriter com cancelamento limpo ----------
const typingTimers = new WeakMap();

function typewrite(el, text, speed = 10) {
  if (!el) return;
  const prevTimer = typingTimers.get(el);
  if (prevTimer) clearInterval(prevTimer);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    el.textContent = text;
    return;
  }

  el.textContent = '';
  let i = 0;
  const step = text.length > 180 ? 3 : 2;
  const timer = setInterval(() => {
    i += step;
    el.textContent = text.slice(0, i);
    if (i >= text.length) {
      el.textContent = text;
      clearInterval(timer);
      typingTimers.delete(el);
    }
  }, speed);
  typingTimers.set(el, timer);
}

function animateDirection(el, dir) {
  if (!el) return;
  el.classList.remove('slide-in-right', 'slide-in-left');
  void el.offsetWidth;
  el.classList.add(dir < 0 ? 'slide-in-left' : 'slide-in-right');
}

// ---------- Controlador reutilizável de carrossel (botões, teclado e swipe) ----------
function setupCarousel({ total, onRender, containerEl, prevBtn, nextBtn, dotsEl, onUserAction }) {
  let index = 0;

  if (dotsEl) {
    dotsEl.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'dot-ind';
      dot.setAttribute('aria-label', `Ir para item ${i + 1}`);
      dot.addEventListener('click', () => {
        onUserAction?.();
        go(i, i >= index ? 1 : -1);
      });
      dotsEl.appendChild(dot);
    }
  }

  function go(nextIndex, dir = 1) {
    index = (nextIndex + total) % total;
    onRender(index, dir);
    if (dotsEl) {
      [...dotsEl.children].forEach((d, idx) => {
        d.classList.toggle('active', idx === index);
      });
    }
  }

  prevBtn?.addEventListener('click', () => {
    onUserAction?.();
    go(index - 1, -1);
  });

  nextBtn?.addEventListener('click', () => {
    onUserAction?.();
    go(index + 1, 1);
  });

  if (containerEl) {
    // Setas do teclado quando o card está em foco
    containerEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        onUserAction?.();
        go(index + 1, 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onUserAction?.();
        go(index - 1, -1);
      }
    });

    // Swipe no celular
    let startX = null;
    containerEl.addEventListener('touchstart', (e) => {
      startX = e.touches[0].clientX;
    }, { passive: true });

    containerEl.addEventListener('touchend', (e) => {
      if (startX === null) return;
      const diff = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(diff) > 45) {
        onUserAction?.();
        go(diff < 0 ? index + 1 : index - 1, diff < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  go(0, 1);
  return { go, getIndex: () => index };
}

// ---------- SLIDE 1: Caminho de uma requisição + Simulador automático ----------
(() => {
  const STEPS = [
    {
      badge: 'CAMADA 01 • CLIENTE',
      title: 'Você abre homelabs21.duckdns.org',
      desc: 'O navegador negocia TLS/HTTPS, baixa os arquivos estáticos e dispara chamadas assíncronas para /api/status (telemetria) e /api/chat (assistente).',
      termLabel: 'GET /projeto.html HTTP/1.1',
      code: `$ curl -I https://homelabs21.duckdns.org
HTTP/1.1 200 OK
Server: nginx
Content-Security-Policy: default-src 'self'
X-Frame-Options: SAMEORIGIN`
    },
    {
      badge: 'CAMADA 02 • DNS DINÂMICO',
      title: 'DuckDNS resolve o domínio para o IP de casa',
      desc: 'Como a banda larga residencial troca de IP periodicamente, o agendador crond no S21+ mantém o subdomínio sempre apontando para o roteador certo.',
      termLabel: 'crond • sincronização DNS',
      code: `# Rotina periódica no Termux
Host:    homelabs21.duckdns.org
Rota:    IP público -> Port Forwarding -> S21+
Status:  OK (latência reduzida)`
    },
    {
      badge: 'CAMADA 03 • REVERSE PROXY',
      title: 'NGINX encerra o HTTPS e roteia cada endpoint',
      desc: 'Arquivos HTML, CSS e JS saem direto do disco, enquanto /api/status e /api/chat são encaminhados internamente sem expor portas desnecessárias.',
      termLabel: 'nginx.conf • roteamento',
      code: `location /           -> ~/lab/web/site/
location /api/status -> monitor Python (local)
location /api/chat   -> http://127.0.0.1:3000/chat
Permissões estritas: chmod 644`
    },
    {
      badge: 'CAMADA 04 • BACK-END',
      title: 'Node.js (Express) e Python executam as regras',
      desc: 'O serviço s21monitor lê métricas do sistema operacional, enquanto o bot-site na porta 3000 valida entradas, controla timeout de 25s e gerencia fallbacks.',
      termLabel: 'runit • serviços em execução',
      code: `run: bot-site   -> node --env-file=.env server.js
run: s21monitor -> coleta RAM, disco e uptime
run: nginx      -> proxy reverso HTTPS
Fallback automático se um modelo retornar 503`
    },
    {
      badge: 'CAMADA 05 • DADOS & IA',
      title: 'SQLite injeta contexto e o Gemini gera a resposta',
      desc: 'A pergunta é cruzada com a base de conhecimento local em SQLite e enviada à API do Gemini; caso falte internet ou cota, o fallback local assume.',
      termLabel: 'POST /api/chat • 200 OK',
      code: `{
  "assunto": "IA + SQLite",
  "modelos": ["gemini-3-flash-preview", "gemini-2.5-flash"],
  "timeout_ms": 25000,
  "fallback_local": "habilitado"
}`
    }
  ];

  const nodes = [...document.querySelectorAll('#req-carousel .req-node')];
  const pipeFill = document.getElementById('req-pipe-fill');
  const counter = document.getElementById('req-counter');
  const badge = document.getElementById('req-badge');
  const title = document.getElementById('req-title');
  const desc = document.getElementById('req-desc');
  const termLabel = document.getElementById('req-term-label');
  const code = document.getElementById('req-code');
  const stageBody = document.getElementById('req-stage-body');
  const simBtn = document.getElementById('req-sim-btn');

  let simTimer = null;

  function stopSim() {
    if (!simTimer) return;
    clearInterval(simTimer);
    simTimer = null;
    if (simBtn) {
      simBtn.textContent = '▶ Simular pacote';
      simBtn.classList.remove('sim-active');
    }
  }

  const ctrl = setupCarousel({
    total: STEPS.length,
    containerEl: document.getElementById('req-carousel'),
    prevBtn: document.getElementById('req-prev'),
    nextBtn: document.getElementById('req-next'),
    dotsEl: document.getElementById('req-dots'),
    onUserAction: stopSim,
    onRender(idx, dir) {
      const item = STEPS[idx];
      if (counter) counter.textContent = `Etapa 0${idx + 1} / 0${STEPS.length}`;
      if (pipeFill) pipeFill.style.width = `${((idx + 1) / STEPS.length) * 100}%`;
      if (badge) badge.textContent = item.badge;
      if (title) title.textContent = item.title;
      if (desc) desc.textContent = item.desc;
      if (termLabel) termLabel.textContent = item.termLabel;

      animateDirection(stageBody, dir);
      typewrite(code, item.code, 9);

      nodes.forEach((n, i) => {
        n.classList.toggle('active', i === idx);
        n.classList.toggle('passed', i < idx);
        n.setAttribute('aria-selected', String(i === idx));
      });
    }
  });

  nodes.forEach((n, idx) => {
    n.addEventListener('click', () => {
      stopSim();
      ctrl.go(idx, idx >= ctrl.getIndex() ? 1 : -1);
    });
  });

  simBtn?.addEventListener('click', () => {
    if (simTimer) {
      stopSim();
      return;
    }
    simBtn.textContent = '■ Parar simulação';
    simBtn.classList.add('sim-active');
    ctrl.go(0, 1);

    let step = 0;
    simTimer = setInterval(() => {
      step++;
      if (step >= STEPS.length) {
        stopSim();
        return;
      }
      ctrl.go(step, 1);
    }, 3200);
  });
})();

// ---------- SLIDE 2: Como começou (com ilustrações animadas por capítulo) ----------
(() => {
  const CHAPTERS = [
    {
      num: '01',
      title: 'Um smartphone potente parado virou laboratório',
      text: 'Em vez de deixar um Galaxy S21+ encostado ou alugar VPS para estudar redes e back-end, a proposta foi transformar o próprio aparelho em um servidor Linux permanente em casa.',
      tags: ['Galaxy S21+', 'Baixo consumo', 'Reaproveitamento']
    },
    {
      num: '02',
      title: 'Linux no bolso com Termux e processos 24/7',
      text: 'Com Termux e o supervisor runit configurados, o aparelho passou a manter daemons rodando continuamente, com acesso remoto por SSH direto da estação Fedora.',
      tags: ['Android 15', 'Termux', 'runit', 'SSH']
    },
    {
      num: '03',
      title: 'Da rede local para a internet com NGINX e HTTPS',
      text: 'Com DuckDNS, redirecionamento de portas, certificados TLS e política CSP rígida no NGINX, o laboratório ganhou endereço público seguro na internet.',
      tags: ['NGINX', 'DuckDNS', 'HTTPS/TLS', 'CSP']
    },
    {
      num: '04',
      title: 'Telemetria ao vivo e histórico de 30 dias',
      text: 'Um serviço em Python passou a expor RAM, armazenamento, tempo ligado e contagem de acessos em tempo real, transformando o celular em um painel vivo.',
      tags: ['Python', 'Telemetria', '/api/status']
    },
    {
      num: '05',
      title: 'Assistente com SQLite + IA e fluxo via GitHub',
      text: 'Entrou um chatbot em Node.js integrado ao SQLite e à API do Gemini, com todo o código versionado no GitHub e publicado direto do Fedora para o S21+.',
      tags: ['Node.js', 'SQLite', 'Gemini API', 'Fedora + Git']
    }
  ];

  const counter = document.getElementById('story-counter');
  const fill = document.getElementById('story-fill');
  const num = document.getElementById('story-num');
  const title = document.getElementById('story-title');
  const text = document.getElementById('story-text');
  const tagsEl = document.getElementById('story-tags');
  const bodyEl = document.getElementById('story-body');
  const arts = [...document.querySelectorAll('.story-art')];

  setupCarousel({
    total: CHAPTERS.length,
    containerEl: document.getElementById('story-carousel'),
    prevBtn: document.getElementById('story-prev'),
    nextBtn: document.getElementById('story-next'),
    dotsEl: document.getElementById('story-dots'),
    onRender(idx, dir) {
      const ch = CHAPTERS[idx];
      if (counter) counter.textContent = `Capítulo 0${idx + 1} / 0${CHAPTERS.length}`;
      if (fill) fill.style.width = `${((idx + 1) / CHAPTERS.length) * 100}%`;
      if (num) num.textContent = ch.num;
      if (title) title.textContent = ch.title;
      if (text) text.textContent = ch.text;
      if (tagsEl) {
        tagsEl.innerHTML = ch.tags.map((t) => `<span class="story-tag">${t}</span>`).join('');
      }
      arts.forEach((a, i) => a.classList.toggle('active', i === idx));
      animateDirection(bodyEl, dir);
    }
  });
})();

// ---------- SLIDE 3: Fluxo de Deploy (Fedora -> GitHub -> S21+) ----------
(() => {
  const DEPLOY_STEPS = [
    {
      badge: 'ETAPA 01 • WORKSTATION',
      title: 'Edição e testes locais no Fedora Linux',
      desc: 'Todo código HTML, CSS, JS e backend nasce no VS Code dentro da pasta ~/Projetos/s21-homelab, mantendo JS separado do HTML para respeitar a CSP.',
      termLabel: 'fedora:~/Projetos/s21-homelab',
      code: `$ cd ~/Projetos/s21-homelab
$ code .
$ node --check portal.js && node --check projeto.js
# Sintaxe validada antes do commit`
    },
    {
      badge: 'ETAPA 02 • VERSIONAMENTO',
      title: 'Histórico salvo e sincronizado no GitHub',
      desc: 'Cada melhoria vira um commit rastreável na branch main do repositório público homelabs21, autenticado via GitHub CLI (gh) sem precisar digitar senha.',
      termLabel: 'git -> origin/main',
      code: `$ git add .
$ git commit -m "Novo tour Cyberpunk Limpo com slides"
$ git push
To https://github.com/eduardoserjonidev-del/homelabs21.git
   main -> main`
    },
    {
      badge: 'ETAPA 03 • TRANSFERÊNCIA',
      title: 'Envio direto via SCP e ajuste de permissões',
      desc: 'Os arquivos estáticos são copiados pela rede local via SSH/SCP para o Termux e recebem permissão 644 para o NGINX ler sem erro 403.',
      termLabel: 'scp -> s21:~/lab/web/site/',
      code: `$ scp index.html projeto.html portal.js projeto.js s21:~/lab/web/site/
$ ssh s21 "chmod 644 ~/lab/web/site/*.{html,js}"
100% transferido com integridade`
    },
    {
      badge: 'ETAPA 04 • PRODUÇÃO',
      title: 'Site atualizado no ar sem derrubar o servidor',
      desc: 'Arquivos estáticos entram instantaneamente no ar. Quando há alteração no bot-site, basta um sv restart bot-site validando os logs em tempo real.',
      termLabel: 's21 • verificação final',
      code: `$ ssh s21 "sv status \$PREFIX/var/service/nginx"
run: nginx: (pid 14247) online
$ curl -s https://homelabs21.duckdns.org/api/status
{"status":"ok"}`
    }
  ];

  const nodes = [...document.querySelectorAll('.deploy-node')];
  const pipeFill = document.getElementById('deploy-pipe-fill');
  const counter = document.getElementById('deploy-counter');
  const badge = document.getElementById('deploy-badge');
  const title = document.getElementById('deploy-title-card');
  const desc = document.getElementById('deploy-desc');
  const termLabel = document.getElementById('deploy-term-label');
  const code = document.getElementById('deploy-code');
  const stage = document.getElementById('deploy-stage');

  const ctrl = setupCarousel({
    total: DEPLOY_STEPS.length,
    containerEl: document.getElementById('deploy-carousel'),
    prevBtn: document.getElementById('deploy-prev'),
    nextBtn: document.getElementById('deploy-next'),
    dotsEl: document.getElementById('deploy-dots'),
    onRender(idx, dir) {
      const item = DEPLOY_STEPS[idx];
      if (counter) counter.textContent = `Passo 0${idx + 1} / 0${DEPLOY_STEPS.length}`;
      if (pipeFill) pipeFill.style.width = `${((idx + 1) / DEPLOY_STEPS.length) * 100}%`;
      if (badge) badge.textContent = item.badge;
      if (title) title.textContent = item.title;
      if (desc) desc.textContent = item.desc;
      if (termLabel) termLabel.textContent = item.termLabel;

      animateDirection(stage, dir);
      typewrite(code, item.code, 9);

      nodes.forEach((n, i) => {
        n.classList.toggle('active', i === idx);
        n.classList.toggle('passed', i < idx);
        n.setAttribute('aria-selected', String(i === idx));
      });
    }
  });

  nodes.forEach((n, idx) => {
    n.addEventListener('click', () => ctrl.go(idx, idx >= ctrl.getIndex() ? 1 : -1));
  });
})();

// ---------- SLIDE 4: Raio-X dos Serviços (runit) ----------
(() => {
  const SERVICES = [
    {
      name: 'SERVIÇO • NGINX',
      role: 'Porta de entrada HTTPS e Proxy Reverso',
      impact: 'Entrega todas as páginas do portal e encaminha chamadas /api/* com headers de segurança (CSP, X-Frame-Options e TLS). Se parar, o site fica inacessível.',
      port: '443 / 80',
      health: 'runit ativo (auto-restart)',
      cmd: '$ sv status $PREFIX/var/service/nginx',
      wave: 'M0 44 L45 44 L58 44 L66 16 L76 66 L86 30 L94 44 L145 44 L158 44 L166 14 L176 68 L186 28 L194 44 L260 44'
    },
    {
      name: 'SERVIÇO • BOT-SITE',
      role: 'API Express do Assistente com SQLite + Gemini',
      impact: 'Recebe mensagens em POST /api/chat, lê a base local SQLite e consulta a fila de modelos Gemini com fallback automático caso ocorra HTTP 503 ou timeout.',
      port: '127.0.0.1:3000',
      health: 'Node.js --env-file=.env',
      cmd: '$ tail -n 20 $PREFIX/var/log/sv/bot-site/current',
      wave: 'M0 42 L35 42 L48 20 L60 62 L72 20 L84 42 L130 42 L145 18 L158 64 L170 22 L182 42 L260 42'
    },
    {
      name: 'SERVIÇO • S21MONITOR',
      role: 'Coletor de Telemetria em Tempo Real',
      impact: 'Monitora RAM, armazenamento, uptime e acessos dos últimos 30 dias, alimentando tanto a barra superior quanto os medidores LED do painel.',
      port: 'Local (/api/status)',
      health: 'Python • coleta contínua',
      cmd: '$ curl -s https://homelabs21.duckdns.org/api/status',
      wave: 'M0 48 L30 48 L45 32 L60 48 L75 26 L90 48 L120 48 L135 28 L150 48 L165 20 L180 48 L260 48'
    },
    {
      name: 'SERVIÇO • CROND',
      role: 'Agendador de Tarefas e Atualização DNS',
      impact: 'Executa rotinas silenciosas em intervalos fixos, como renovar o IP dinâmico no DuckDNS para o domínio nunca perder o endereço do S21+.',
      port: 'Background daemon',
      health: 'Agendamento contínuo',
      cmd: '$ sv status $PREFIX/var/service/crond',
      wave: 'M0 44 L60 44 L70 22 L78 44 L138 44 L148 22 L156 44 L216 44 L226 22 L234 44 L260 44'
    },
    {
      name: 'SERVIÇO • SSHD',
      role: 'Acesso Remoto Seguro pela Rede Local',
      impact: 'Permite administrar o S21+ direto do terminal do Fedora, subir arquivos com SCP, inspecionar logs e reiniciar serviços sem encostar na tela do celular.',
      port: '8022 (Termux SSH)',
      health: 'Chave pública configurada',
      cmd: '$ ssh s21 "sv status $PREFIX/var/service/*"',
      wave: 'M0 44 L28 44 L40 18 L52 56 L64 44 L112 44 L124 18 L136 56 L148 44 L196 44 L208 18 L220 56 L232 44 L260 44'
    }
  ];

  const tabs = [...document.querySelectorAll('.svc-tab')];
  const counter = document.getElementById('svc-counter');
  const nameEl = document.getElementById('svc-name');
  const roleEl = document.getElementById('svc-role');
  const impactEl = document.getElementById('svc-impact');
  const portEl = document.getElementById('svc-port');
  const healthEl = document.getElementById('svc-health');
  const cmdEl = document.getElementById('svc-cmd');
  const stage = document.getElementById('svc-stage');
  const wavePath = document.getElementById('svc-wave-path');

  const ctrl = setupCarousel({
    total: SERVICES.length,
    containerEl: document.getElementById('svc-carousel'),
    prevBtn: document.getElementById('svc-prev'),
    nextBtn: document.getElementById('svc-next'),
    dotsEl: document.getElementById('svc-dots'),
    onRender(idx, dir) {
      const s = SERVICES[idx];
      if (counter) counter.textContent = `Serviço 0${idx + 1} / 0${SERVICES.length}`;
      if (nameEl) nameEl.textContent = s.name;
      if (roleEl) roleEl.textContent = s.role;
      if (impactEl) impactEl.textContent = s.impact;
      if (portEl) portEl.textContent = s.port;
      if (healthEl) healthEl.textContent = s.health;
      if (cmdEl) cmdEl.textContent = s.cmd;
      if (wavePath) wavePath.setAttribute('d', s.wave);

      animateDirection(stage, dir);
      tabs.forEach((t, i) => {
        t.classList.toggle('active', i === idx);
        t.setAttribute('aria-selected', String(i === idx));
      });
    }
  });

  tabs.forEach((t, idx) => {
    t.addEventListener('click', () => ctrl.go(idx, idx >= ctrl.getIndex() ? 1 : -1));
  });
})();

// ---------- Roadmap com abas animadas ----------
(() => {
  const ROADMAP = {
    done: [
      { title: 'Portal com água em pixel art & Filtro de Natal', desc: 'Simulação de física de ondas em Canvas com toggle de gotas, neve natalina e gaveta de contatos.' },
      { title: 'Bot com SQLite + Gemini resiliente', desc: 'Fila automática de modelos, timeout ampliado para 25s e fallback local sem derrubar o chat.' },
      { title: 'Sincronização Fedora → GitHub → S21+', desc: 'Repositório público versionado via GitHub CLI e deploy direto no Termux com permissões corretas.' }
    ],
    doing: [
      { title: 'Nova identidade visual Cyberpunk Limpo', desc: 'Tour interativo com slides de arquitetura, deploy, serviços runit e telemetria em LED.' },
      { title: 'Automação de deploy em 1 comando', desc: 'Script unificado no Fedora para testar sintaxe, fazer commit/push e publicar no S21+.' }
    ],
    next: [
      { title: 'Jogo retrô no navegador (jogo.html)', desc: 'Experimento estilo FPS raycasting compilado em Rust + WebAssembly rodando direto no Canvas.' },
      { title: 'Integração de sensores IoT via HTTPS', desc: 'Leituras reais de placas ESP8266 / Arduino enviadas direto para o painel do homelab.' }
    ]
  };

  const tabs = [...document.querySelectorAll('.rm-tab')];
  const list = document.getElementById('rm-list');

  function renderRoadmap(key) {
    if (!list) return;
    const cls = key === 'doing' ? 'progress' : key === 'next' ? 'next' : '';
    list.innerHTML = ROADMAP[key]
      .map((item) => `<li class="rm-card ${cls}"><strong>${item.title}</strong><span>${item.desc}</span></li>`)
      .join('');
    tabs.forEach((t) => {
      const active = t.dataset.rm === key;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
  }

  tabs.forEach((t) => t.addEventListener('click', () => renderRoadmap(t.dataset.rm)));
  renderRoadmap('done');
})();

// ---------- Efeitos visuais globais: Spotlight, Scroll Reveal e Barra de Leitura ----------
(() => {
  // Spotlight no mouse (desligado no touch)
  document.querySelectorAll('.spotlight-card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      card.style.setProperty('--my', `${e.clientY - rect.top}px`);
    });
  });

  // Scroll Reveal com IntersectionObserver
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('is-visible'));
  }

  // Barra de progresso no topo
  const bar = document.getElementById('scroll-progress');
  window.addEventListener('scroll', () => {
    if (!bar) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const pct = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
    bar.style.width = `${pct.toFixed(1)}%`;
  }, { passive: true });
})();

// ---------- Filtro de Natal otimizado (pausa loop quando desligado) ----------
(() => {
  const canvas = document.getElementById('snow-canvas');
  const btn = document.getElementById('natal-toggle');
  const label = document.getElementById('natal-label');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  let natalEnabled = localStorage.getItem('s21_natal') !== '0';
  let flakes = [];
  let rafId = null;

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const count = Math.min(55, Math.max(20, Math.floor(window.innerWidth / 28)));
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() > 0.72 ? 3 : 2,
      vy: 0.45 + Math.random() * 0.8,
      phase: Math.random() * Math.PI * 2,
      gold: Math.random() > 0.82
    }));
  }

  function tick() {
    if (!natalEnabled) {
      rafId = null;
      return;
    }
    if (!document.hidden) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const f of flakes) {
        f.y += f.vy;
        f.phase += 0.02;
        f.x += Math.sin(f.phase) * 0.35;
        if (f.y > canvas.height) {
          f.y = -4;
          f.x = Math.random() * canvas.width;
        }
        ctx.fillStyle = f.gold ? 'rgba(255, 209, 102, 0.78)' : 'rgba(224, 247, 255, 0.65)';
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.r, f.r);
      }
    }
    rafId = requestAnimationFrame(tick);
  }

  function syncUI() {
    document.body.classList.toggle('natal-mode', natalEnabled);
    if (btn && label) {
      btn.classList.toggle('off', !natalEnabled);
      btn.setAttribute('aria-pressed', String(natalEnabled));
      label.textContent = natalEnabled ? 'natal: on' : 'natal: off';
    }
    if (natalEnabled) {
      if (!rafId) rafId = requestAnimationFrame(tick);
    } else {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  btn?.addEventListener('click', () => {
    natalEnabled = !natalEnabled;
    localStorage.setItem('s21_natal', natalEnabled ? '1' : '0');
    syncUI();
  });

  window.addEventListener('resize', resize);
  resize();
  syncUI();
})();

// ---------- Telemetria LED ao vivo + Status do HUD (/api/status) ----------
(() => {
  const SEGMENTS = 14;
  const ramBar = document.getElementById('led-ram');
  const diskBar = document.getElementById('led-disk');
  const valRam = document.getElementById('val-ram');
  const valDisk = document.getElementById('val-disk');
  const valUptime = document.getElementById('val-uptime');
  const valLatency = document.getElementById('val-latency');
  const pill = document.getElementById('status-pill');
  const statusText = document.getElementById('status-text');
  const scopeStatus = document.getElementById('scope-status');

  function initBar(el) {
    if (!el) return;
    el.innerHTML = Array.from({ length: SEGMENTS }, () => '<i class="led-seg"></i>').join('');
  }

  function updateBar(el, pct) {
    if (!el || pct == null || Number.isNaN(pct)) return;
    const clamped = Math.max(0, Math.min(100, Number(pct)));
    const lit = Math.round((clamped / 100) * SEGMENTS);
    const segs = [...el.children];
    segs.forEach((seg, i) => {
      seg.className = 'led-seg';
      if (i < lit) {
        if (i >= 11) seg.classList.add('on-high');
        else if (i >= 8) seg.classList.add('on-mid');
        else seg.classList.add('on-low');
      }
    });
  }

  initBar(ramBar);
  initBar(diskBar);

  async function refreshTelemetry() {
    const t0 = performance.now();
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const d = await res.json();
      const ms = Math.max(1, Math.round(performance.now() - t0));

      if (pill && statusText) {
        pill.className = 'status-pill on';
        statusText.textContent = `S21+ • ${ms}ms`;
      }
      if (scopeStatus) scopeStatus.textContent = 'RUN • ONLINE';
      if (valLatency) valLatency.textContent = `${ms} ms`;

      const ram = d.ram ?? d.ram_percent;
      if (ram != null) {
        if (valRam) valRam.textContent = `${Number(ram).toFixed(0)}%`;
        updateBar(ramBar, ram);
      }

      const disk = d.disk ?? d.storage ?? d.disco ?? d.disk_percent;
      if (disk != null) {
        if (valDisk) valDisk.textContent = `${Number(disk).toFixed(0)}%`;
        updateBar(diskBar, disk);
      } else if (valDisk) {
        valDisk.textContent = 'monitorado';
      }

      if (valUptime && d.uptime) {
        valUptime.textContent = d.uptime;
      }
    } catch {
      if (pill && statusText) {
        pill.className = 'status-pill off';
        statusText.textContent = 'S21+ offline';
      }
      if (scopeStatus) scopeStatus.textContent = 'OFFLINE';
    }
  }

  refreshTelemetry();
  setInterval(refreshTelemetry, 30000);
})();