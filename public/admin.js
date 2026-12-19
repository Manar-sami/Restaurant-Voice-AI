// ============================================================
// Restaurant Voice AI - Admin Dashboard
// ============================================================

let menuCache = [];
let categoriesCache = [];
let knowledgeCache = [];
let editingItemId = null;
let editingCatId = null;
let editingKnId = null;
let soundEnabled = true;
let knownOrderIds = new Set();
let seenFirstLoad = false;
let currentFilter = '';
let audioContext = null;
let eventSource = null;

const $ = (id) => document.getElementById(id);

// ============================================================
// 1) Auth
// ============================================================
async function checkAuth() {
  try {
    const res = await fetch('/api/admin/me');
    const data = await res.json();
    if (data.admin) showDashboard();
    else showLogin();
  } catch { showLogin(); }
}

function showLogin() {
  $('loginScreen').classList.remove('hidden');
  $('dashboard').classList.add('hidden');
}

function showDashboard() {
  $('loginScreen').classList.add('hidden');
  $('dashboard').classList.remove('hidden');
  loadAll();
  connectSSE();
}

$('loginBtn').onclick = async () => {
  const email = $('email').value.trim();
  const password = $('password').value;
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  if (data.ok) showDashboard();
  else {
    $('loginError').textContent = data.error || 'فشل الدخول';
    $('loginError').classList.remove('hidden');
  }
};

$('password').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('loginBtn').click();
});

$('logoutBtn').onclick = async () => {
  await fetch('/api/admin/logout', { method: 'POST' });
  if (eventSource) eventSource.close();
  showLogin();
};

checkAuth();

// ============================================================
// 2) Tabs
// ============================================================
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    $('tab-' + btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'orders') {
      $('newOrdersBadge').classList.add('hidden');
      $('newOrdersBadge').textContent = '0';
    }

 if (btn.dataset.tab === 'messages') {
    $('newMessagesBadge').classList.add('hidden');
    $('newMessagesBadge').textContent = '0';
    loadMessages();
}
  };
});

// ============================================================
// 3) SSE
// ============================================================
function connectSSE() {
  try {
    eventSource = new EventSource('/api/events');

    eventSource.addEventListener('new-order', (event) => {
      const order = JSON.parse(event.data);
      playBeep();
      const badge = $('newOrdersBadge');
      badge.textContent = String(parseInt(badge.textContent || '0') + 1);
      badge.classList.remove('hidden');
      loadOrders(order.id);
      if (Notification.permission === 'granted') {
        new Notification('🍽️ طلب جديد', {
          body: `${order.customer_name || 'عميل'} — ${order.total} شيكل`
        });
      }
    });

    eventSource.addEventListener('new-message', (event) => {
    const message = JSON.parse(event.data);
    const badge = $('newMessagesBadge');

    playBeep();

    if (badge) {
        const count = Number(badge.textContent) || 0;
        badge.textContent = String(count + 1);
        badge.classList.remove('hidden');
    }

    if (Notification.permission === 'granted') {
        new Notification('✉️ رسالة تواصل جديدة', {
            body: `وصلتك رسالة من ${message.full_name || 'عميل'}`
        });
    }

    if (typeof Swal !== 'undefined') {
        Swal.fire({
            icon: 'info',
            title: 'رسالة تواصل جديدة',
            text: `وصلتك رسالة جديدة من ${message.full_name || 'عميل'}`,
            confirmButtonText: 'حسناً',
            confirmButtonColor: '#c9a44c',
            background: '#141518',
            color: '#ffffff'
        });
    }
});

    eventSource.onerror = () => {
      eventSource.close();
      setTimeout(connectSSE, 5000);
    };
  } catch (e) {
    console.warn('SSE فشل:', e);
    setTimeout(connectSSE, 5000);
  }
}

if ('Notification' in window && Notification.permission === 'default') {
  Notification.requestPermission();
}

// ============================================================
// 4) Beep
// ============================================================
function playBeep() {
  if (!soundEnabled) return;
  try {
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    const playNote = (frequency, startTime, duration) => {
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.connect(gain);
      gain.connect(audioContext.destination);
      osc.frequency.value = frequency;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.001, audioContext.currentTime + startTime);
      gain.gain.exponentialRampToValueAtTime(0.35, audioContext.currentTime + startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + startTime + duration);
      osc.start(audioContext.currentTime + startTime);
      osc.stop(audioContext.currentTime + startTime + duration + 0.05);
    };
    playNote(880, 0, 0.15);
    playNote(1100, 0.2, 0.15);
    playNote(880, 0.4, 0.2);
  } catch (e) { console.warn('Audio error:', e); }
}

// ============================================================
// 5) Load All
// ============================================================
function loadAll() {
  Promise.all([loadCategories(), loadKnowledge()]).then(() => {
    loadOrders();
    loadMenu();
    loadSettings();
  });
}

// ============================================================
// 6) Orders
// ============================================================

async function loadOrders(newOrderId = null) {
  try {
    const response = await fetch('/api/orders');

    if (!response.ok) {
      throw new Error('فشل تحميل الطلبات');
    }

    const orders = await response.json();

    const filtered = currentFilter
      ? orders.filter(o => o.status === currentFilter)
      : orders;

    const container = $('ordersList');

    const escapeOrderHTML = value =>
      String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
      })[char]);

    const formatOrderPrice = value =>
      `${Number(value || 0).toFixed(2)} شيكل`;

    if (!seenFirstLoad) {
      orders.forEach(o => knownOrderIds.add(o.id));
      seenFirstLoad = true;
    }

    if (!filtered.length) {
      container.innerHTML = '<p style="color:#6b7280">ما في طلبات.</p>';
      return;
    }

    container.innerHTML = filtered.map(order => {
      const isNew = !knownOrderIds.has(order.id);

      if (isNew) knownOrderIds.add(order.id);

      const statusClass =
        order.status === 'جديد' ? 'new' :
        order.status === 'مكتمل' || order.status === 'ملغي' ? 'done' : '';

      const flashClass = newOrderId === order.id ? 'flash' : '';

      const itemsHTML = (Array.isArray(order.items) ? order.items : [])
        .map(item => {
          const quantity = Number(item.quantity) || 0;
          const unitPrice = Number(item.unit_price) || 0;
          const subtotal = Number(item.subtotal) || quantity * unitPrice;

          const variant = item.selected_variant?.name
            ? `<div>الحجم: ${escapeOrderHTML(item.selected_variant.name)}</div>`
            : '';

          const modifiers = Array.isArray(item.selected_modifiers)
            ? item.selected_modifiers
            : [];

          const modifiersHTML = modifiers.length
            ? `<div>الإضافات: ${modifiers.map(modifier =>
                escapeOrderHTML(modifier.name || modifier)
              ).join('، ')}</div>`
            : '';

          return `
            <div class="order-item">
              <strong>${escapeOrderHTML(item.name)}</strong>
              <div>الكمية: ${quantity}</div>
              ${variant}
              ${modifiersHTML}
              <div>سعر الوحدة: ${formatOrderPrice(unitPrice)}</div>
              <div>المجموع الفرعي: ${formatOrderPrice(subtotal)}</div>
            </div>
          `;
        }).join('');

      return `
        <div class="order-card ${statusClass} ${flashClass}">
          <div class="order-head">
            <strong>طلب #${order.id}</strong>
            <span>${new Date(order.created_at).toLocaleString('ar-EG')}</span>
          </div>

          <div class="order-customer">
            <div>👤 <b>${escapeOrderHTML(order.customer_name || 'بدون اسم')}</b></div>
            <div>📞 <b>${escapeOrderHTML(order.customer_phone || '-')}</b></div>
            <div>📍 ${escapeOrderHTML(order.customer_address || '-')}</div>
            ${order.notes ? `<div>📝 ${escapeOrderHTML(order.notes)}</div>` : ''}
          </div>

          <div class="order-items">
            ${itemsHTML || '<p>لا توجد تفاصيل للمنتجات</p>'}
          </div>

          <div class="order-foot">
            <span class="order-total">
              المجموع: ${formatOrderPrice(order.total)}
            </span>

            <div class="order-actions">
              <select onchange="updateOrderStatus(${Number(order.id)}, this.value)">
                <option ${order.status === 'جديد' ? 'selected' : ''}>جديد</option>
                <option ${order.status === 'قيد التحضير' ? 'selected' : ''}>قيد التحضير</option>
                <option ${order.status === 'مكتمل' ? 'selected' : ''}>مكتمل</option>
                <option ${order.status === 'ملغي' ? 'selected' : ''}>ملغي</option>
              </select>

              <button class="danger small" onclick="deleteOrder(${Number(order.id)})">🗑️</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

  } catch (e) {
    console.warn('load orders error:', e);
  }
}

window.updateOrderStatus = async (id, status) => {
  await fetch('/api/orders/' + id, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
  loadOrders();
};

window.deleteOrder = async (id) => {
  if (!confirm('حذف الطلب؟')) return;
  await fetch('/api/orders/' + id, { method: 'DELETE' });
  loadOrders();
};

$('filterStatus').onchange = (e) => { currentFilter = e.target.value; loadOrders(); };
$('soundToggle').onclick = () => {
  soundEnabled = !soundEnabled;
  $('soundToggle').textContent = '🔔 الصوت: ' + (soundEnabled ? 'ON' : 'OFF');
  if (soundEnabled) playBeep();
};

// ============================================================
// 7) Categories
// ============================================================
async function loadCategories() {
  try {
    categoriesCache = await (await fetch('/api/categories')).json();
    updateCategorySelect();
    renderCategoriesList();
  } catch (e) { console.warn('load categories error:', e); }
}

function updateCategorySelect() {
  const select = $('itemCategory');
  if (!select) return;
  select.innerHTML = '<option value="">-- اختر الفئة --</option>' +
    categoriesCache.map(c => `<option value="${c.name}">${c.name}</option>`).join('');
}

function renderCategoriesList() {
  const container = $('categoriesList');
  if (!container) return;

  if (!categoriesCache.length) {
    container.innerHTML = '<p style="color:#6b7280">ما في فئات بعد. أضف أول فئة.</p>';
    return;
  }

  container.innerHTML = categoriesCache.map(cat => {
    const itemsCount = menuCache.filter(m => m.category === cat.name).length;
    let previewStyle = `background-color: ${cat.bg_color || '#b8860b'};`;
    let hasImage = false;
    if (cat.bg_image) {
      previewStyle = `background-image: url('${cat.bg_image}');`;
      hasImage = true;
    }

    return `
      <div class="cat-card">
        <div class="cat-preview ${hasImage ? 'has-bg-image' : ''}" style="${previewStyle}">
          <h4>${cat.name}</h4>
          ${cat.description ? `<p>${cat.description}</p>` : ''}
        </div>
        <div class="cat-info">
          <div class="sort">ترتيب: <b>${cat.sort_order}</b></div>
          <div class="count">${itemsCount} صنف</div>
        </div>
        <div class="cat-actions">
          <button class="primary small" onclick="editCategory(${cat.id})">تعديل</button>
          <button class="danger small" onclick="deleteCategory(${cat.id})">حذف</button>
        </div>
      </div>
    `;
  }).join('');
}

window.editCategory = (id) => {
  const cat = categoriesCache.find(c => c.id === id);
  if (cat) openCategoryModal(cat);
};

window.deleteCategory = async (id) => {
  if (!confirm('حذف الفئة؟')) return;
  try {
    const res = await fetch('/api/categories/' + id, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) { alert(data.error || 'فشل الحذف'); return; }
    loadCategories();
    loadMenu();
  } catch (e) { alert('فشل الحذف: ' + e.message); }
};

$('addCatBtn').onclick = () => openCategoryModal();

function openCategoryModal(cat = null) {
  editingCatId = cat?.id || null;
  $('catModalTitle').textContent = cat ? 'تعديل فئة' : 'إضافة فئة';
  $('catName').value = cat?.name || '';
  $('catDesc').value = cat?.description || '';
  $('catBgColor').value = cat?.bg_color || '#b8860b';
  $('catBgImageUrl').value = cat?.bg_image || '';
  $('catBgImage').value = '';
  $('catSort').value = cat?.sort_order ?? 0;
  $('catModal').classList.remove('hidden');
}

$('cancelCatModal').onclick = () => {
  $('catModal').classList.add('hidden');
  editingCatId = null;
};

$('saveCat').onclick = async () => {
  const name = $('catName').value.trim();
  if (!name) { alert('اسم الفئة مطلوب'); return; }

  let bgImage = $('catBgImageUrl').value || '';
  const file = $('catBgImage').files[0];
  if (file) {
    const fd = new FormData();
    fd.append('image', file);
    const res = await fetch('/api/upload', { method: 'POST', body: fd });
    const data = await res.json();
    if (data.url) bgImage = data.url;
  }

  const body = {
    name,
    description: $('catDesc').value.trim(),
    bg_color: $('catBgColor').value,
    bg_image: bgImage,
    sort_order: Number($('catSort').value) || 0
  };

  const url = editingCatId ? '/api/categories/' + editingCatId : '/api/categories';
  const method = editingCatId ? 'PUT' : 'POST';

  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'فشل الحفظ'); return; }

  $('catModal').classList.add('hidden');
  editingCatId = null;
  loadCategories();
  loadMenu();
};

// ============================================================
// 8) Menu
// ============================================================
async function loadMenu() {
  try {
    menuCache = await (await fetch('/api/menu')).json();

    const table = $('menuTable');
    table.innerHTML = `
      <div class="menu-row header">
        <div>صورة</div>
        <div>الاسم</div>
        <div>السعر</div>
        <div>الفئة</div>
        <div>ترتيب</div>
        <div>الحالة</div>
        <div>إجراءات</div>
      </div>
    ` + menuCache.map(item => `
      <div class="menu-row">
        <div>
          ${item.image ? `<img src="${item.image}">` : '<div class="no-img">🍽️</div>'}
        </div>
        <div>
          <div class="name">${item.name}</div>
          <div class="desc">
            ${item.description || ''}
            ${item.variants && item.variants.length
              ? `<br><span style="color:#b8860b">أنواع: ${item.variants.map(v => v.name).join('، ')}</span>`
              : ''}
            ${item.allergens ? `<br><span style="color:#c0392b">⚠️ ${item.allergens}</span>` : ''}
          </div>
        </div>
        <div class="price">${item.price} شيكل</div>
        <div><span class="cat">${item.category}</span></div>
        <div class="sort-badge">${item.sort_order || 0}</div>
        <div>
          <span class="tag ${item.available ? '' : 'off'}">
            ${item.available ? 'متوفر' : 'موقوف'}
          </span>
        </div>
        <div style="display:flex;gap:6px">
          <button class="primary small" onclick="editItem(${item.id})">تعديل</button>
          <button class="danger small" onclick="deleteItem(${item.id})">حذف</button>
        </div>
      </div>
    `).join('');
  } catch (e) { console.warn('load menu error:', e); }
}

window.editItem = (id) => {
  const item = menuCache.find(m => m.id === id);
  if (item) openItemModal(item);
};

window.deleteItem = async (id) => {
  if (!confirm('حذف الصنف؟')) return;
  await fetch('/api/menu/' + id, { method: 'DELETE' });
  loadMenu();
};

$('addItemBtn').onclick = () => openItemModal();

function openItemModal(item = null) {
  editingItemId = item?.id || null;
  $('modalTitle').textContent = item ? 'تعديل صنف' : 'إضافة صنف';
  $('itemName').value = item?.name || '';
  $('itemPrice').value = item?.price || '';
  $('itemCategory').value = item?.category || '';
  $('itemDesc').value = item?.description || '';
  $('itemAvailable').checked = item ? item.available !== false : true;
  $('itemImage').value = '';
  $('itemSort').value = item?.sort_order ?? 0;
  $('itemVariants').value = item?.variants?.length
    ? item.variants.map(v => `${v.name} | ${v.priceDelta || 0}`).join('\n')
    : '';
  $('itemModifiers').value = item?.modifiers?.length
    ? item.modifiers.map(m => `${m.name} | ${m.price || 0}`).join('\n')
    : '';
  $('itemAllergens').value = item?.allergens || '';
  $('itemIsSpicy').checked = !!item?.is_spicy;
  $('itemIsVegetarian').checked = !!item?.is_vegetarian;
  $('itemModal').classList.remove('hidden');
}

$('cancelModal').onclick = () => {
  $('itemModal').classList.add('hidden');
  editingItemId = null;
};

function parseVariants(text) {
  return text.split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const [name, delta] = line.split('|').map(s => s.trim());
      return { name, priceDelta: Number(delta) || 0 };
    })
    .filter(v => v.name);
}

function parseModifiers(text) {
  return text.split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const [name, price] = line.split('|').map(s => s.trim());
      return { name, price: Number(price) || 0 };
    })
    .filter(m => m.name);
}

$('saveItem').onclick = async () => {
  const name = $('itemName').value.trim();
  const price = Number($('itemPrice').value);
  const category = $('itemCategory').value;

  if (!name || !price || !category) {
    alert('الاسم والسعر والفئة مطلوبة');
    return;
  }

  let imageUrl = editingItemId
    ? (menuCache.find(m => m.id === editingItemId)?.image || '')
    : '';

  const file = $('itemImage').files[0];
  if (file) {
    const fd = new FormData();
    fd.append('image', file);
    const res = await fetch('/api/upload', { method: 'POST', body: fd });
    const data = await res.json();
    if (data.url) imageUrl = data.url;
  }

  const body = {
    name,
    price,
    category,
    description: $('itemDesc').value.trim(),
    available: $('itemAvailable').checked,
    image: imageUrl,
    variants: parseVariants($('itemVariants').value),
    modifiers: parseModifiers($('itemModifiers').value),
    allergens: $('itemAllergens').value.trim(),
    is_spicy: $('itemIsSpicy').checked,
    is_vegetarian: $('itemIsVegetarian').checked,
    sort_order: Number($('itemSort').value) || 0
  };

  const url = editingItemId ? '/api/menu/' + editingItemId : '/api/menu';
  const method = editingItemId ? 'PUT' : 'POST';

  await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  $('itemModal').classList.add('hidden');
  editingItemId = null;
  loadMenu();
};

// ============================================================
// 9) Knowledge / FAQ
// ============================================================
async function loadKnowledge() {
  try {
    knowledgeCache = await (await fetch('/api/knowledge')).json();
    renderKnowledgeList();
  } catch (e) { console.warn('load knowledge error:', e); }
}

function renderKnowledgeList() {
  const container = $('knowledgeList');
  if (!container) return;

  if (!knowledgeCache.length) {
    container.innerHTML = '<p style="color:#6b7280">ما في معلومات بعد. اضغط "+ إضافة معلومة" لتبدأ.</p>';
    return;
  }

  container.innerHTML = knowledgeCache.map(k => `
    <div class="knowledge-card">
      <div class="knowledge-body">
        ${k.question ? `<div class="knowledge-q">❓ ${k.question}</div>` : ''}
        <div class="knowledge-a">💡 ${k.answer}</div>
        <div class="knowledge-meta">
          <span class="cat">${k.category}</span>
          <span class="sort">ترتيب: ${k.sort_order}</span>
        </div>
      </div>
      <div class="knowledge-actions">
        <button class="primary small" onclick="editKnowledge(${k.id})">تعديل</button>
        <button class="danger small" onclick="deleteKnowledge(${k.id})">حذف</button>
      </div>
    </div>
  `).join('');
}

window.editKnowledge = (id) => {
  const kn = knowledgeCache.find(k => k.id === id);
  if (kn) openKnowledgeModal(kn);
};

window.deleteKnowledge = async (id) => {
  if (!confirm('حذف هذه المعلومة؟')) return;
  await fetch('/api/knowledge/' + id, { method: 'DELETE' });
  loadKnowledge();
};

$('addKnowledgeBtn').onclick = () => openKnowledgeModal();

function openKnowledgeModal(kn = null) {
  editingKnId = kn?.id || null;
  $('knowledgeModalTitle').textContent = kn ? 'تعديل معلومة' : 'إضافة معلومة';
  $('knQuestion').value = kn?.question || '';
  $('knAnswer').value = kn?.answer || '';
  $('knCategory').value = kn?.category || 'عام';
  $('knSort').value = kn?.sort_order ?? 0;
  $('knowledgeModal').classList.remove('hidden');
}

$('cancelKnModal').onclick = () => {
  $('knowledgeModal').classList.add('hidden');
  editingKnId = null;
};

$('saveKn').onclick = async () => {
  const answer = $('knAnswer').value.trim();
  if (!answer) { alert('الجواب مطلوب'); return; }

  const body = {
    question: $('knQuestion').value.trim(),
    answer,
    category: $('knCategory').value.trim() || 'عام',
    sort_order: Number($('knSort').value) || 0
  };

  const url = editingKnId ? '/api/knowledge/' + editingKnId : '/api/knowledge';
  const method = editingKnId ? 'PUT' : 'POST';

  await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  $('knowledgeModal').classList.add('hidden');
  editingKnId = null;
  loadKnowledge();
};

// ============================================================
// 10) Settings
// ============================================================
async function loadSettings() {
  try {
    const settings = await (await fetch('/api/settings')).json();
    const form = $('settingsForm');
    const fields = [
      'restaurantName', 'tagline', 'phone', 'address', 'hours', 'currency', 'about', 'logo',
      'deliveryTime', 'deliveryFee', 'minOrder', 'deliveryAreas', 'paymentMethods', 'branches'
    ];
    fields.forEach(key => {
      if (form.elements[key]) form.elements[key].value = settings[key] || '';
    });
  } catch (e) { console.warn('load settings error:', e); }
}

$('settingsForm').onsubmit = async (e) => {
  e.preventDefault();
  const form = e.target;
  const fields = [
    'restaurantName', 'tagline', 'phone', 'address', 'hours', 'currency', 'about', 'logo',
    'deliveryTime', 'deliveryFee', 'minOrder', 'deliveryAreas', 'paymentMethods', 'branches'
  ];
  const data = {};
  fields.forEach(key => { data[key] = form.elements[key].value; });

  await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  alert('تم الحفظ ✅');
};

// ============================================================
// 11) Scan
// ============================================================
$('scanBtn').onclick = async () => {
  const file = $('scanInput').files[0];
  if (!file) { alert('اختر صورة أولاً'); return; }

  $('scanResult').innerHTML = '<p>⏳ جاري التحليل...</p>';

  const fd = new FormData();
  fd.append('image', file);

  try {
    const res = await fetch('/api/upload/scan', { method: 'POST', body: fd });
    const data = await res.json();
    if (!data.items || !data.items.length) {
      $('scanResult').innerHTML = '<p>لم يتم العثور على أصناف.</p>';
      return;
    }
    $('scanResult').innerHTML = '<h3 style="margin-bottom:12px">الأصناف المستخرجة:</h3>' +
      data.items.map(item => `
        <div class="scan-item">
          <div>
            <strong>${item.name}</strong> — ${item.category || ''}
            <div style="font-size:12px;color:#6b7280">${item.desc || ''}</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <span>${item.price} شيكل</span>
            <button class="primary small" onclick='addScannedItem(${JSON.stringify(item).replace(/'/g, "&#39;")})'>+ أضف</button>
          </div>
        </div>
      `).join('');
  } catch (e) {
    $('scanResult').innerHTML = '<p style="color:#dc2626">فشل: ' + e.message + '</p>';
  }
};

window.addScannedItem = async (item) => {
  await fetch('/api/menu', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...item,
      available: true,
      variants: [],
      modifiers: [],
      allergens: '',
      is_spicy: false,
      is_vegetarian: false
    })
  });
  loadMenu();
  alert('تمت الإضافة ✅');
};


async function loadMessages() {
    const container = $('messagesList');
    const filter = $('messagesFilter');

    if (!container) return;

    try {
        container.innerHTML = '<p>جاري تحميل الرسائل...</p>';

        const status = filter?.value || '';
        const url = status
            ? `/api/admin/contact-messages?status=${encodeURIComponent(status)}`
            : '/api/admin/contact-messages';

        const res = await fetch(url);

        if (!res.ok) {
            throw new Error('فشل تحميل الرسائل');
        }

        const messages = await res.json();

        if (!messages.length) {
            container.innerHTML = '<p>لا توجد رسائل حالياً.</p>';
            return;
        }

        const escapeHTML = (value) => {
            return String(value ?? '').replace(/[&<>"']/g, char => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            })[char]);
        };

        const subjects = {
            inquiry: 'استفسار',
            complaint: 'شكوى',
            suggestion: 'اقتراح',
            feedback: 'ملاحظات',
            other: 'أخرى'
        };

        const statuses = {
            new: 'جديدة',
            read: 'مقروءة',
            replied: 'تم الرد عليها'
        };

        container.innerHTML = messages.map(message => `
            <div class="message-card">
                <div class="message-card-header">
                    <strong>${escapeHTML(message.full_name)}</strong>
                    <span class="message-status ${escapeHTML(message.status)}">
    ${escapeHTML(statuses[message.status] || message.status)}
</span>
                </div>

                <div>📧 ${escapeHTML(message.email)}</div>
                <div>📞 ${escapeHTML(message.phone)}</div>
                <div>📌 ${escapeHTML(subjects[message.subject] || message.subject)}</div>
                <div>🕒 ${new Date(message.created_at).toLocaleString('ar')}</div>

                <div class="message-content">
                    ${escapeHTML(message.message)}
                </div>
            </div>
        `).join('');

    } catch (error) {
        container.innerHTML = '<p>حدث خطأ أثناء تحميل الرسائل.</p>';
        console.error(error);
    }
}

$('messagesFilter')?.addEventListener('change', loadMessages);

$('refreshMessagesBtn')?.addEventListener('click', loadMessages);