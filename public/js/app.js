// ============================================================
// Restaurant Voice AI - Customer Interface (Voice Assistant)
// ============================================================


// ============================================================
// 1) State
// ============================================================

let currentOrder = [];
let settings = { currency: 'شيكل' };
let pendingFinalize = false;

// Recording state
let recognition = null;
let isRecording = false;
let isPaused = false;
let accumulatedText = '';

// سياق المحادثة
let chatHistory = [];


// ============================================================
// 2) DOM
// ============================================================

const $ = (id) => document.getElementById(id);

const chatBox     = $('chatBox');
const micBtn      = $('micBtn');
const pauseBtn    = $('pauseBtn');
const resumeBtn   = $('resumeBtn');
const deleteBtn   = $('deleteBtn');
const readCartBtn = $('readCartBtn');
const sendBtn     = $('sendBtn');
const textInput   = $('textInput');
const statusEl    = $('statusText');


// ============================================================
// 3) Helpers
// ============================================================

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}


// ============================================================
// 4) Customer Info
// ============================================================

const CUSTOMER_KEY = 'restaurant_customer';

function getCustomer() {
  try {
    return JSON.parse(sessionStorage.getItem(CUSTOMER_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveCustomer(c) {
  sessionStorage.setItem(CUSTOMER_KEY, JSON.stringify(c));
}

function hasCustomerInfo() {
  const c = getCustomer();

  return !!(
    c.phone &&
    c.phone.trim() &&
    c.address &&
    c.address.trim()
  );
}


// ============================================================
// 5) Load Site Settings
// ============================================================

async function loadSite() {
  try {
    const response = await fetch('/api/settings');

    if (!response.ok) throw new Error('فشل تحميل الإعدادات');

    settings = await response.json();

  } catch (e) {
    console.warn('خطأ في تحميل إعدادات الموقع:', e);
  }
}


// ============================================================
// 6) Typing Indicator (3 نقاط متحركة)
// ============================================================

function showTypingIndicator() {
  clearTypingIndicator();

  const div = document.createElement('div');
  div.id = 'typingIndicator';
  div.className = 'msg bot typing-indicator';
  div.innerHTML = '<span></span><span></span><span></span>';

  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function clearTypingIndicator() {
  const el = document.getElementById('typingIndicator');
  if (el) el.remove();
}


// ============================================================
// 7) Recording State Machine
// ============================================================

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

function setStatus(text, type) {
  if (!statusEl) return;

  statusEl.textContent = text;
  statusEl.className = 'status ' + type;
}

function updateRecordingUI(state) {
  // state: 'idle' | 'recording' | 'paused'

  micBtn.classList.toggle('hidden', state !== 'idle');
  pauseBtn.classList.toggle('hidden', state !== 'recording');
  resumeBtn.classList.toggle('hidden', state !== 'paused');

  if (state === 'recording') {
    micBtn.classList.add('active');
    setStatus('🎤 أستمع إليك...', 'recording');

  } else if (state === 'paused') {
    micBtn.classList.remove('active');
    setStatus('⏸️ متوقف مؤقتاً — اضغط استئناف', 'paused');

  } else {
    micBtn.classList.remove('active');
    setStatus('جاهز للاستماع', 'idle');
  }
}

function startSpeechRecognition() {
  if (!SpeechRecognition) {
    alert('متصفحك لا يدعم التسجيل. استخدم Google Chrome أو Edge.');
    return;
  }

  recognition = new SpeechRecognition();

  recognition.lang = 'ar-SA';
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    isRecording = true;
    isPaused = false;
    updateRecordingUI('recording');
  };

  recognition.onresult = (event) => {
    let interim = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const t = event.results[i][0].transcript;

      if (event.results[i].isFinal) {
        accumulatedText += t + ' ';
      } else {
        interim += t;
      }
    }

    // الكتابة المباشرة بمربع الإرسال — مش بالمحادثة
    textInput.value = (accumulatedText + interim).trim();
  };

  recognition.onerror = (event) => {
    if (event.error === 'no-speech') return;

    console.warn('Speech error:', event.error);

    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      alert('لم يتم السماح بالمايك. رجاءً اسمح من إعدادات المتصفح.');

      isRecording = false;
      isPaused = false;

      updateRecordingUI('idle');
    }
  };

  recognition.onend = () => {
    if (isRecording && !isPaused) {
      try {
        recognition.start();
      } catch (e) {}
    }
  };

  try {
    recognition.start();
  } catch (e) {
    console.error('Speech start error:', e);
  }
}

function handleMicClick() {
  textInput.value = '';
  accumulatedText = '';

  isRecording = false;
  isPaused = false;

  startSpeechRecognition();
}

function handlePauseClick() {
  if (!isRecording) return;

  isPaused = true;
  isRecording = false;

  if (recognition) {
    try {
      recognition.abort();
    } catch (e) {}

    recognition = null;
  }

  accumulatedText = textInput.value;
  updateRecordingUI('paused');
}

function handleResumeClick() {
  if (!isPaused) return;

  isPaused = false;
  startSpeechRecognition();
}

function handleDeleteClick() {
  textInput.value = '';
  accumulatedText = '';

  if (isRecording || isPaused) {
    isRecording = false;
    isPaused = false;

    if (recognition) {
      try {
        recognition.abort();
      } catch (e) {}

      recognition = null;
    }

    updateRecordingUI('idle');
  }
}

function handleSendClick() {
  // لو عم يسجل، وقف التسجيل أول
  if (isRecording || isPaused) {
    isRecording = false;
    isPaused = false;

    if (recognition) {
      try {
        recognition.abort();
      } catch (e) {}

      recognition = null;
    }

    updateRecordingUI('idle');
  }

  const text = textInput.value.trim();

  if (!text) return;

  textInput.value = '';
  accumulatedText = '';

  handleUserMessage(text);
}


// ============================================================
// 8) Text to Speech
// ============================================================

let ttsVoice = null;

const AR_DIGIT_MAP_FOR_TTS = {
  '٠':'0','١':'1','٢':'2','٣':'3','٤':'4',
  '٥':'5','٦':'6','٧':'7','٨':'8','٩':'9'
};

function normalizeDigitsForTTS(text) {
  return String(text).replace(/[٠-٩]/g, d => AR_DIGIT_MAP_FOR_TTS[d]);
}

function numberToArabicWords(n) {
  n = parseInt(n, 10);

  if (isNaN(n)) return String(n);
  if (n === 0) return 'صفر';
  if (n < 0) return 'سالب ' + numberToArabicWords(-n);

  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];

  const teens = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];

  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];

  const hundreds = ['', 'مئة', 'مئتان', 'ثلاثمئة', 'أربعمئة', 'خمسمئة', 'ستمئة', 'سبعمئة', 'ثمانمئة', 'تسعمئة'];

  if (n < 10) return ones[n];
  if (n < 20) return teens[n - 10];

  if (n < 100) {
    const t = Math.floor(n / 10);
    const o = n % 10;

    return o ? `${ones[o]} و${tens[t]}` : tens[t];
  }

  if (n < 1000) {
    const h = Math.floor(n / 100);
    const rest = n % 100;

    return rest ? `${hundreds[h]} و${numberToArabicWords(rest)}` : hundreds[h];
  }

  if (n < 10000) {
    const th = Math.floor(n / 1000);
    const rest = n % 1000;

    const thText = th === 1 ? 'ألف' : th === 2 ? 'ألفان' : `${ones[th]} آلاف`;

    return rest ? `${thText} و${numberToArabicWords(rest)}` : thText;
  }

  return String(n);
}

function normalizeNumbersForTTS(text) {
  const western = normalizeDigitsForTTS(text);

  return western.replace(/\d+/g, m => {
    if (m.length > 6) return m;

    return numberToArabicWords(parseInt(m, 10));
  });
}

function loadVoices() {
  const voices = speechSynthesis.getVoices();

  ttsVoice = voices.find(v => v.lang && v.lang.startsWith('ar')) || null;
}

if ('speechSynthesis' in window) {
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;
}

function speak(text) {
  if (!('speechSynthesis' in window) || !text) return;

  window.speechSynthesis.cancel();

  const spokenText = normalizeNumbersForTTS(String(text));

  const u = new SpeechSynthesisUtterance(spokenText);

  u.lang = 'ar-SA';
  u.rate = 1.05;
  u.pitch = 1;

  if (ttsVoice) u.voice = ttsVoice;

  speechSynthesis.speak(u);
}

// زر قراءة السلة كاملة

function handleReadCartClick() {
  if (!currentOrder.length) {
    speak('سلتك فاضية، ما في طلبات حالياً');
    return;
  }

  const currency = settings.currency || 'شيكل';

  let text = 'طلبك الحالي: ';

  currentOrder.forEach(item => {
    const variant = item.variant ? ` ${item.variant}` : '';

    text += `${item.qty} ${item.name}${variant}. `;
  });

  const total = currentOrder.reduce((s, i) => s + i.qty * i.price, 0);

  text += `المجموع ${total} ${currency}`;

  speak(text);
}


// ============================================================
// 9) Send User Message to Server
// ============================================================

async function handleUserMessage(text) {
  if (!text || !text.trim()) return;

  if (pendingFinalize && currentOrder.length && !hasCustomerInfo()) {
    addMessage(text, 'user');
    openCustomerModal();
    return;
  }

  addMessage(text, 'user');

  showTypingIndicator();

  setStatus('🤔 شامي يفكر...', 'thinking');

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text,
        order: currentOrder,
        customer: getCustomer(),
        history: chatHistory.slice(-6)
      })
    });

    const data = await response.json();

    clearTypingIndicator();

    chatHistory.push({ role: 'user', content: text });
    chatHistory.push({ role: 'bot', content: data.reply || '' });

    if (chatHistory.length > 20) chatHistory = chatHistory.slice(-20);

    addMessage(data.reply || 'عذراً.', 'bot');

    if (Array.isArray(data.order)) {
      currentOrder = data.order;
      renderCart();
    }

    if (data.requiresInfo) {
      pendingFinalize = true;

      setTimeout(openCustomerModal, 500);

      setStatus('جاهز للاستماع', 'idle');

      return;
    }

    // ========================================================
    // إتمام الطلب ومسح بيانات العميل بعد نجاح التسليم
    // ========================================================

    if (data.finalized) {
      setStatus('✅ تم تسليم طلبك!', 'idle');

      // مسح معلومات العميل المحفوظة
      sessionStorage.removeItem(CUSTOMER_KEY);

      // تصفير بيانات الطلب والمحادثة
      currentOrder = [];
      chatHistory = [];
      pendingFinalize = false;

      renderCart();

    } else {
      setStatus('جاهز للاستماع', 'idle');
    }

  } catch (error) {
    clearTypingIndicator();

    console.error(error);

    addMessage('حدث خطأ في الاتصال.', 'bot');

    setStatus('خطأ في الاتصال', 'idle');
  }
}


// ============================================================
// 10) Add Message (with per-message play button)
// ============================================================

function addMessage(text, who) {
  const div = document.createElement('div');

  div.className = 'msg ' + who;

  if (who === 'bot') {
    div.dataset.raw = String(text);

    const playBtn = document.createElement('button');

    playBtn.type = 'button';
    playBtn.className = 'play-msg-btn';
    playBtn.title = 'اقرأ هذا الرد';
    playBtn.setAttribute('aria-label', 'اقرأ هذا الرد');

    playBtn.innerHTML = '<i class="fa-solid fa-volume-high"></i>';

    playBtn.style.cssText =
      'display:inline-flex;align-items:center;justify-content:center;' +
      'background:rgba(212,175,98,0.12);border:1px solid rgba(212,175,98,0.3);' +
      'color:#d4af62;cursor:pointer;padding:4px 8px;font-size:11px;' +
      'border-radius:6px;margin-left:8px;vertical-align:middle;';

    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      speak(div.dataset.raw);
    });

    const textSpan = document.createElement('span');

    textSpan.innerHTML = escapeHtml(text).replace(/\n/g, '<br>');

    div.appendChild(playBtn);
    div.appendChild(textSpan);

  } else {
    div.textContent = String(text);
  }

  chatBox.appendChild(div);

  chatBox.scrollTop = chatBox.scrollHeight;
}


// ============================================================
// 11) Render Cart
// ============================================================

function renderCart() {
  const list = $('cartList');

  if (!list) return;

  const currency = settings.currency || 'شيكل';

  if (!currentOrder.length) {
    list.innerHTML = `
      <li class="empty">
        <i class="fa-solid fa-basket-shopping"></i>
        <span>لسه ما أضفت أي وجبة</span>
        <small>احكي لشامي شو بتحب تطلب</small>
      </li>
    `;

    const totalEl = $('cartTotal');

    if (totalEl) totalEl.textContent = '0 ' + currency;

    return;
  }

  list.innerHTML = currentOrder.map((item, idx) => {
    const variantText = item.variant ? ` (${item.variant})` : '';
    const notesText = item.notes ? ` — ${item.notes}` : '';

    const qty = Number(item.qty) || 0;
    const price = Number(item.price) || 0;
    const lineTotal = qty * price;

    return `
      <li data-idx="${idx}">
        <div class="item-info">
          <strong>${escapeHtml(item.name)}${escapeHtml(variantText)}</strong>
          <span>${qty} × ${price} ${currency}${escapeHtml(notesText)}</span>
        </div>

        <div class="item-actions">
          <span class="item-price">${lineTotal} ${currency}</span>

          <button
            type="button"
            class="remove-item-btn"
            data-idx="${idx}"
            title="حذف"
            aria-label="حذف ${escapeHtml(item.name)}"
            style="display:inline-flex;align-items:center;justify-content:center;background:rgba(231,76,60,0.12);border:1px solid rgba(231,76,60,0.3);color:#e74c3c;cursor:pointer;padding:4px 8px;font-size:12px;border-radius:6px;margin-right:6px;">

            <i class="fa-solid fa-trash"></i>

          </button>
        </div>
      </li>
    `;
  }).join('');

  const total = currentOrder.reduce(
    (sum, i) => sum + (Number(i.qty) || 0) * (Number(i.price) || 0),
    0
  );

  const totalEl = $('cartTotal');

  if (totalEl) totalEl.textContent = total + ' ' + currency;

  list.querySelectorAll('.remove-item-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();

      const idx = Number(btn.dataset.idx);

      if (Number.isInteger(idx) && idx >= 0 && idx < currentOrder.length) {
        currentOrder.splice(idx, 1);
        renderCart();
      }
    });
  });
}


// ============================================================
// 12) Quick Actions
// ============================================================

document.querySelectorAll('.quick').forEach(btn => {
  btn.addEventListener('click', () => {
    handleUserMessage(btn.dataset.quick);
  });
});


// ============================================================
// 13) Finalize Button
// ============================================================

if ($('finalizeBtn')) {
  $('finalizeBtn').addEventListener('click', () => {
    if (!currentOrder.length) {
      addMessage('ما في طلب بعد 😅', 'bot');
      return;
    }

    if (!hasCustomerInfo()) {
      pendingFinalize = true;
      openCustomerModal();
      return;
    }

    handleUserMessage('تم، سلم الأوردر');
  });
}


// ============================================================
// 14) Customer Modal
// ============================================================

function openCustomerModal() {
  const c = getCustomer();

  $('custName').value = c.name || '';
  $('custPhone').value = c.phone || '';
  $('custAddress').value = c.address || '';
  $('custNotes').value = c.notes || '';

  $('modalError').classList.add('hidden');

  $('customerModal').classList.remove('hidden');
}

const modalCancelBtn = $('modalCancel');

if (modalCancelBtn) {
  modalCancelBtn.onclick = () => {
    $('customerModal').classList.add('hidden');

    pendingFinalize = false;

    setStatus('جاهز للاستماع', 'idle');
  };
}

const modalConfirmBtn = $('modalConfirm');

if (modalConfirmBtn) {
  modalConfirmBtn.onclick = () => {
    const name = $('custName').value.trim();
    const phone = $('custPhone').value.trim();
    const address = $('custAddress').value.trim();
    const notes = $('custNotes').value.trim();

    if (!name) {
      showModalError('الاسم مطلوب');
      return;
    }

    if (!phone) {
      showModalError('رقم الهاتف مطلوب');
      return;
    }

    if (!/^[0-9+\-\s]{7,}$/.test(phone)) {
      showModalError('رقم الهاتف غير صحيح');
      return;
    }

    if (!address || address.length < 5) {
      showModalError('العنوان مطلوب');
      return;
    }

    // حفظ معلومات العميل
    saveCustomer({
      name,
      phone,
      address,
      notes
    });

    $('customerModal').classList.add('hidden');

    if (pendingFinalize) {
      pendingFinalize = false;

      handleUserMessage('تم، سلم الأوردر');
    }
  };
}

function showModalError(message) {
  const el = $('modalError');

  el.textContent = message;

  el.classList.remove('hidden');
}


// ============================================================
// 15) Wire Buttons
// ============================================================

if (micBtn) micBtn.addEventListener('click', handleMicClick);

if (pauseBtn) pauseBtn.addEventListener('click', handlePauseClick);

if (resumeBtn) resumeBtn.addEventListener('click', handleResumeClick);

if (deleteBtn) deleteBtn.addEventListener('click', handleDeleteClick);

if (readCartBtn) readCartBtn.addEventListener('click', handleReadCartClick);

if (sendBtn) sendBtn.addEventListener('click', handleSendClick);

if (textInput) {
  textInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSendClick();
    }
  });
}


// ============================================================
// 16) Init
// ============================================================

loadSite();

const yearEl = $('year');

if (yearEl) yearEl.textContent = new Date().getFullYear();

renderCart();

updateRecordingUI('idle');