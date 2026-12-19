document.addEventListener('DOMContentLoaded', () => {
  const checkoutForm = document.getElementById('checkoutForm');
  const customerName = document.getElementById('customerName');
  const customerPhone = document.getElementById('customerPhone');
  const deliveryArea = document.getElementById('deliveryArea');
  const deliveryAddress = document.getElementById('deliveryAddress');
  const orderNotes = document.getElementById('orderNotes');

  const checkoutItems = document.getElementById('checkoutItems');
  const checkoutCount = document.getElementById('checkoutCount');
  const checkoutSubtotal = document.getElementById('checkoutSubtotal');
  const checkoutDeliveryFee = document.getElementById('checkoutDeliveryFee');
  const checkoutTotal = document.getElementById('checkoutTotal');
  const confirmOrderBtn = document.getElementById('confirmOrderBtn');

  let cartItems = [];
  let settings = {};
  let currency = 'شيكل';
  let deliveryFee = 0;

  function formatPrice(price) {
    return `${Number(price).toFixed(2)} ${currency}`;
  }

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    })[char]);
  }

  async function loadSettings() {
    const response = await fetch('/api/settings');

    if (!response.ok) {
      throw new Error('فشل تحميل إعدادات المطعم');
    }

    settings = await response.json();

    currency = settings.currency || 'شيكل';
    deliveryFee = Number(settings.deliveryFee) || 0;

    const areas = String(settings.deliveryAreas || '')
      .split(/[,،]/)
      .map(area => area.trim())
      .filter(Boolean);

    deliveryArea.innerHTML = '<option value="">اختر المنطقة</option>';

    areas.forEach(area => {
      const option = document.createElement('option');
      option.value = area;
      option.textContent = area;
      deliveryArea.appendChild(option);
    });
  }

  async function loadCustomer() {
    const response = await fetch('/api/auth/me');

    if (!response.ok) {
      throw new Error('فشل تحميل بيانات المستخدم');
    }

    const data = await response.json();

    if (!data.loggedIn || !data.user) {
      window.location.href = '/login';
      return;
    }

    customerName.value = data.user.name || '';
    customerPhone.value = data.user.phone || '';
  }

  async function loadCart() {
    checkoutItems.innerHTML = `
      <div class="checkout-loading">
        <i class="fa-solid fa-spinner fa-spin"></i>
        <p>جاري تحميل تفاصيل الطلب...</p>
      </div>
    `;

    const response = await fetch('/api/cart');

    if (!response.ok) {
      throw new Error('فشل تحميل السلة');
    }

    const data = await response.json();
    cartItems = Array.isArray(data.items) ? data.items : [];

    renderCart();
  }

 
function renderCart() {
  if (cartItems.length === 0) {
    checkoutItems.innerHTML = '<p class="checkout-empty">سلتك فارغة حالياً</p>';
    updateSummary(0, 0);
    confirmOrderBtn.disabled = true;
    return;
  }

  checkoutItems.innerHTML = cartItems.map(item => {
    const modifiers = Array.isArray(item.selected_modifiers)
      ? item.selected_modifiers
      : [];

    return `
      <div class="checkout-item">
        <div class="checkout-item-info">
          <h3>${escapeHTML(item.name)}</h3>
          <p>الكمية: ${Number(item.quantity)}</p>

          ${item.selected_variant?.name
            ? `<p>الحجم: ${escapeHTML(item.selected_variant.name)}</p>`
            : ''}

          ${modifiers.length
            ? `<p>الإضافات: ${modifiers.map(modifier =>
                escapeHTML(modifier.name || modifier)
              ).join('، ')}</p>`
            : ''}
        </div>

        <strong>${formatPrice(item.subtotal)}</strong>
      </div>
    `;
  }).join('');

  const count = cartItems.reduce(
    (sum, item) => sum + Number(item.quantity), 0
  );

  const subtotal = cartItems.reduce(
    (sum, item) => sum + Number(item.subtotal), 0
  );

  updateSummary(count, subtotal);
  confirmOrderBtn.disabled = false;
}


  function updateSummary(count, subtotal) {
    checkoutCount.textContent = count;
    checkoutSubtotal.textContent = formatPrice(subtotal);

    const fee = count > 0 ? deliveryFee : 0;
    checkoutDeliveryFee.textContent = formatPrice(fee);
    checkoutTotal.textContent = formatPrice(subtotal + fee);
  }

  async function initializeCheckout() {
    try {
      await loadSettings();
      await loadCustomer();
      await loadCart();
    } catch (error) {
      console.error('Checkout error:', error);

      checkoutItems.innerHTML = `
        <p class="checkout-empty">تعذر تحميل بيانات الطلب. يرجى تحديث الصفحة.</p>
      `;

      confirmOrderBtn.disabled = true;

      if (typeof Swal !== 'undefined') {
        Swal.fire({
          icon: 'error',
          title: 'حدث خطأ',
          text: 'تعذر تحميل بيانات إتمام الطلب'
        });
      }
    }
  }


checkoutForm.addEventListener('submit', async event => {
  event.preventDefault();

  if (!checkoutForm.reportValidity()) {
    return;
  }

  if (cartItems.length === 0) {
    return;
  }

  confirmOrderBtn.disabled = true;
  confirmOrderBtn.textContent = 'جاري تأكيد الطلب...';

  try {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        customerName: customerName.value.trim(),
        customerPhone: customerPhone.value.trim(),
        deliveryArea: deliveryArea.value,
        deliveryAddress: deliveryAddress.value.trim(),
        notes: orderNotes.value.trim()
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'تعذر تأكيد الطلب');
    }

    cartItems = [];
    renderCart();

    if (typeof Swal !== 'undefined') {
      await Swal.fire({
        icon: 'success',
        title: 'تم تأكيد طلبك!',
        text: `رقم طلبك: ${data.orderId}`,
        confirmButtonText: 'حسناً'
      });
    } else {
      alert(`تم تأكيد طلبك بنجاح. رقم الطلب: ${data.orderId}`);
    }

  } catch (error) {
    console.error('Submit order error:', error);

    if (typeof Swal !== 'undefined') {
      Swal.fire({
        icon: 'error',
        title: 'تعذر تأكيد الطلب',
        text: error.message
      });
    } else {
      alert(error.message);
    }

  } finally {
    confirmOrderBtn.textContent = 'تأكيد الطلب';
    confirmOrderBtn.disabled = cartItems.length === 0;
  }
});

  initializeCheckout();
});