
// ============================================================
// Support Chatbot
// ============================================================

(function initSupportWidget() {

  const fab = document.getElementById('supportFab');
  const panel = document.getElementById('supportPanel');
  const closeBtn = document.getElementById('supportClose');
  const fullscreenBtn = document.getElementById('supportFullscreen');
  const input = document.getElementById('supportInput');
  const sendBtn = document.getElementById('supportSend');
  const messagesEl = document.getElementById('supportMessages');
  const quickEl = document.getElementById('supportQuick');
  const statusEl2 = document.getElementById('supportStatus');

  let history = [];
  let isSending = false;
  let hasChatted = false;

  fab.addEventListener('click', () => {
    panel.classList.remove('hidden');
    fab.classList.add('active');
    setTimeout(() => input.focus(), 300);
  });

  closeBtn.addEventListener('click', () => {
    panel.classList.add('hidden');
    fab.classList.remove('active');
  });

  fullscreenBtn.addEventListener('click', () => {
    panel.classList.toggle('fullscreen');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.classList.contains('hidden')) {
      if (panel.classList.contains('fullscreen')) panel.classList.remove('fullscreen');
      else closeBtn.click();
    }
  });

  function addMessage(text, who) {
    const div = document.createElement('div');
    div.className = 'support-msg ' + who;

    if (who === 'bot') {
      div.innerHTML = `
        <div class="support-msg-avatar">🤖</div>
        <div class="support-msg-bubble"></div>
      `;
      div.querySelector('.support-msg-bubble').textContent = text;
    } else {
      div.innerHTML = `
        <div class="support-msg-bubble"></div>
      `;
      div.querySelector('.support-msg-bubble').textContent = text;
    }

    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function showTyping() {
    const div = document.createElement('div');
    div.className = 'support-msg bot support-msg-typing';

    div.innerHTML = `
      <div class="support-msg-avatar">🤖</div>
      <div class="support-msg-bubble">
        <div class="support-typing">
          <span></span><span></span><span></span>
        </div>
      </div>
    `;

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
    statusEl2.textContent = 'يكتب...';

    try {
      const response = await fetch('/api/support/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: history.slice(0, -1)
        })
      });

      const data = await response.json();
      typing.remove();

      const reply = data.reply || 'عذراً، ما قدرت أفهم سؤالك.';

      addMessage(reply, 'bot');
      history.push({ role: 'assistant', content: reply });

      if (history.length > 10) history = history.slice(-10);

    } catch (err) {
      typing.remove();
      addMessage('عذراً، في مشكلة بالاتصال. جرّب مرة ثانية.', 'bot');
      console.error(err);

    } finally {
      isSending = false;
      sendBtn.disabled = false;
      input.disabled = false;
      statusEl2.textContent = 'متصل';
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

  document.querySelectorAll('.support-quick-btn').forEach(btn => {
    btn.addEventListener('click', () => sendMessage(btn.dataset.q));
  });

})();
