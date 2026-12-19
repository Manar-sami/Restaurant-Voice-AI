// ============================================================
// Support Chat Widget (reusable)
// ============================================================

const DEFAULTS = {
  endpoint: '/api/support/chat',
  title: 'شامي — مساعد المعلومات',
  welcome: 'أهلاً وسهلاً! 👋<br>أنا شامي، بقدر أساعدك بأي سؤال عن المطعم أو الأكل. اسألني عن الأسعار، المكونات، التوصيل، أو حتى اقتراحات!',
  placeholder: 'اكتب سؤالك هنا...',
  maxHistory: 10,
  loadCss: true,
  quick: [
    { label: '📍 المطعم',   q: 'شو اسم المطعم وعنوانه؟' },
    { label: '⏱️ التوصيل',  q: 'كم مدة التوصيل؟' },
    { label: '🍔 اقتراحات', q: 'شو بتنصحني آكل؟' },
    { label: '🌱 نباتي',    q: 'شو عندكم نباتي؟' }
  ]
};

export function initSupportWidget(options = {}) {
  if (document.getElementById('supportFab')) return; // منع التحميل مرتين

  const cfg = { ...DEFAULTS, ...options };

  // تحميل الـ CSS تلقائياً (المسار نسبةً لهذا الملف مش للصفحة)
  if (cfg.loadCss) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('../css/support-widget.css', import.meta.url).href;
    document.head.appendChild(link);
  }

  // ---------- حقن الـ HTML ----------
  const root = document.createElement('div');
  root.innerHTML = `
    <button id="supportFab" class="support-fab" title="اسأل شامي">
      <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
        <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-2 12H6v-2h12v2zm0-3H6V9h12v2zm0-3H6V6h12v2z"/>
      </svg>
    </button>

    <div id="supportPanel" class="support-panel hidden">
      <div class="support-header">
        <div class="support-header-info">
          <div class="support-avatar">🤖</div>
          <div>
            <div class="support-title"></div>
            <div class="support-subtitle" id="supportStatus">متصل</div>
          </div>
        </div>
        <div class="support-header-actions">
          <button id="supportFullscreen" class="support-icon-btn" title="ملء الشاشة">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>
          </button>
          <button id="supportClose" class="support-icon-btn" title="إغلاق">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
          </button>
        </div>
      </div>

      <div id="supportMessages" class="support-messages">
        <div class="support-msg bot">
          <div class="support-msg-avatar">🤖</div>
          <div class="support-msg-bubble"><span id="supportWelcome"></span></div>
        </div>
      </div>

      <div id="supportQuick" class="support-quick"></div>

      <div class="support-input-area">
        <input id="supportInput" type="text" />
        <button id="supportSend" class="support-send-btn" title="إرسال">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
        </button>
      </div>
    </div>
  `;
  document.body.append(...root.children);

  // ---------- العناصر ----------
  const $ = (id) => document.getElementById(id);
  const fab = $('supportFab');
  const panel = $('supportPanel');
  const closeBtn = $('supportClose');
  const fullscreenBtn = $('supportFullscreen');
  const input = $('supportInput');
  const sendBtn = $('supportSend');
  const messagesEl = $('supportMessages');
  const quickEl = $('supportQuick');
  const statusEl = $('supportStatus');

  panel.querySelector('.support-title').textContent = cfg.title;
  $('supportWelcome').innerHTML = cfg.welcome;
  input.placeholder = cfg.placeholder;

  cfg.quick.forEach(({ label, q }) => {
    const b = document.createElement('button');
    b.className = 'support-quick-btn';
    b.textContent = label;
    b.addEventListener('click', () => sendMessage(q));
    quickEl.appendChild(b);
  });

  // ---------- الحالة ----------
  let history = [];
  let isSending = false;
  let hasChatted = false;

  // ---------- فتح / إغلاق ----------
  fab.addEventListener('click', () => {
    panel.classList.remove('hidden');
    fab.classList.add('active');
    setTimeout(() => input.focus(), 300);
  });

  closeBtn.addEventListener('click', () => {
    panel.classList.add('hidden');
    fab.classList.remove('active');
  });

  fullscreenBtn.addEventListener('click', () => panel.classList.toggle('fullscreen'));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.classList.contains('hidden')) {
      if (panel.classList.contains('fullscreen')) panel.classList.remove('fullscreen');
      else closeBtn.click();
    }
  });

  // ---------- الرسائل ----------
  function addMessage(text, who) {
    const div = document.createElement('div');
    div.className = 'support-msg ' + who;

    if (who === 'bot') {
      const avatar = document.createElement('div');
      avatar.className = 'support-msg-avatar';
      avatar.textContent = '🤖';
      div.appendChild(avatar);
    }
    const bubble = document.createElement('div');
    bubble.className = 'support-msg-bubble';
    bubble.textContent = text;
    div.appendChild(bubble);

    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function showTyping() {
    const div = document.createElement('div');
    div.className = 'support-msg bot support-msg-typing';
    div.innerHTML = `
      <div class="support-msg-avatar">🤖</div>
      <div class="support-msg-bubble">
        <div class="support-typing"><span></span><span></span><span></span></div>
      </div>`;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return div;
  }

  async function sendMessage(text) {
    if (!text.trim() || isSending) return;
    isSending = true;
    sendBtn.disabled = true;
    input.disabled = true;

    if (!hasChatted) {
      quickEl.classList.add('hidden');
      hasChatted = true;
    }

    addMessage(text, 'user');
    history.push({ role: 'user', content: text });

    const typing = showTyping();
    statusEl.textContent = 'يكتب...';

    try {
      const response = await fetch(cfg.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history: history.slice(0, -1) })
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);

      const data = await response.json();
      typing.remove();

      const reply = data.reply || 'عذراً، ما قدرت أفهم سؤالك.';
      addMessage(reply, 'bot');
      history.push({ role: 'assistant', content: reply });
      if (history.length > cfg.maxHistory) history = history.slice(-cfg.maxHistory);
    } catch (err) {
      typing.remove();
      addMessage('عذراً، في مشكلة بالاتصال. جرّب مرة ثانية.', 'bot');
      console.error(err);
    } finally {
      isSending = false;
      sendBtn.disabled = false;
      input.disabled = false;
      statusEl.textContent = 'متصل';
      input.focus();
    }
  }

  sendBtn.addEventListener('click', () => {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    sendMessage(text);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendBtn.click();
    }
  });
}