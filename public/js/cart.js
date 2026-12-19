
document.addEventListener('DOMContentLoaded', () => {
  const cartItemsContainer = document.getElementById('cartItems');
  const cartItemsCount = document.getElementById('cartItemsCount');
  const summaryCount = document.getElementById('summaryCount');
  const subtotalElement = document.getElementById('subtotal');
  const deliveryFeeElement = document.getElementById('deliveryFee');
  const totalElement = document.getElementById('cartTotal');
  const checkoutBtn = document.getElementById('checkoutBtn');

  let cartItems = [];
  let currency = 'شيكل';
  let deliveryFee = 10;


  function formatPrice(price) {
    return `${Number(price).toFixed(2)} ${currency}`;
  }

 

  async function loadSettings() {
    try {
      const response = await fetch('/api/settings');

      if (!response.ok) return;

      const settings = await response.json();

      currency = settings.currency || 'شيكل';
      deliveryFee = Number(
        settings.deliveryFee ?? settings.delivery_fee ?? 10
      );

      if (!Number.isFinite(deliveryFee)) {
        deliveryFee = 10;
      }
    } catch (error) {
      console.error('Settings error:', error);
    }
  }

 
  async function loadCart() {
    cartItemsContainer.innerHTML =
      '<p class="cart-loading">جاري تحميل السلة...</p>';

    try {
      const response = await fetch('/api/cart');

      if (response.status === 401) {
        cartItemsContainer.innerHTML = `
          <div class="cart-empty">
            <i class="fa-solid fa-lock"></i>
            <h3>يجب تسجيل الدخول أولاً</h3>
            <p>سجّل الدخول حتى تتمكن من مشاهدة سلتك.</p>
            <a href="/login" class="continue-shopping">
              تسجيل الدخول
            </a>
          </div>
        `;

        updateHeaderBadge(0);
        updateSummary(0, 0);
        return;
      }

      if (!response.ok) {
        throw new Error('Failed to load cart');
      }

      const data = await response.json();

      cartItems = Array.isArray(data.items) ? data.items : [];

      renderCart();
      updateHeaderBadge(Number(data.count) || 0);

    } catch (error) {
      console.error('Cart loading error:', error);

      cartItemsContainer.innerHTML = `
        <div class="cart-error">
          <i class="fa-solid fa-circle-exclamation"></i>
          <p>حدث خطأ أثناء تحميل السلة.</p>
          <button onclick="location.reload()">إعادة المحاولة</button>
        </div>
      `;
    }
  }

 
  function renderCart() {
    if (cartItems.length === 0) {
      cartItemsContainer.innerHTML = `
        <div class="cart-empty">
          <i class="fa-solid fa-cart-shopping"></i>
          <h3>سلتك فارغة حالياً</h3>
          <p>لم تقوم بإضافة أي منتجات إلى سلتك بعد.</p>
          <a href="./menu" class="continue-shopping">
            تصفح القائمة
          </a>
        </div>
      `;

      updateHeaderBadge(0);
      updateSummary(0, 0);
      return;
    }

    cartItemsContainer.innerHTML = cartItems.map(item => `
     <article class="cart-item" data-cart-id="${item.cart_id}">

     <div class="cart-item-image-wrapper">
  ${
    item.image
      ? `
        <img
          class="cart-item-image"
          src="${escapeHTML(item.image)}"
          alt="${escapeHTML(item.name)}"
          onerror="this.style.display='none'; this.nextElementSibling.style.display='flex'"
        >
        <div class="cart-image-placeholder" style="display:none">
          <i class="fa-solid fa-utensils"></i>
        </div>
      `
      : `
        <div class="cart-image-placeholder">
          <i class="fa-solid fa-utensils"></i>
        </div>
      `
  }
</div>

      <div class="cart-item-info">
  <h3>${escapeHTML(item.name)}</h3>

  <p>${escapeHTML(item.description || '')}</p>

  ${
    Number(item.available) === 1
      ? ''
      : '<span class="unavailable-label">غير متوفر حالياً</span>'
  }

  ${
    item.selected_variant
      ? `
        <div class="cart-item-options">
          <span>
            الحجم: ${escapeHTML(item.selected_variant.name)}
          </span>
        </div>
      `
      : ''
  }

  ${
    Array.isArray(item.selected_modifiers) &&
    item.selected_modifiers.length > 0
      ? `
        <div class="cart-item-options">
          <span>الإضافات:</span>

          ${item.selected_modifiers.map(modifier => `
            <span class="cart-modifier">
              ${escapeHTML(modifier.name)}
              ${Number(modifier.price) > 0
                ? `(+${formatPrice(modifier.price)})`
                : ''}
            </span>
          `).join('')}
        </div>
      `
      : ''
  }

  <strong>
    ${formatPrice(item.unit_price)}
  </strong>
</div>

        <div class="cart-item-actions">
          <div class="quantity-control">
            <button
              type="button"
              class="quantity-btn decrease-quantity"
              data-id="${item.cart_id}"
              ${item.quantity <= 1 ? 'disabled' : ''}
              aria-label="تقليل الكمية"
            >−</button>

            <span>${item.quantity}</span>

            <button
              type="button"
              class="quantity-btn increase-quantity"
              data-id="${item.cart_id}"
              aria-label="زيادة الكمية"
            >+</button>
          </div>

          <button
            type="button"
            class="remove-cart-item"
            data-id="${item.cart_id}"
          >
            <i class="fa-solid fa-trash"></i>
            حذف
          </button>
        </div>

        <div class="cart-item-subtotal">
          ${formatPrice(item.subtotal)}
        </div>

      </article>
    `).join('');

    const count = cartItems.reduce(
      (sum, item) => sum + Number(item.quantity), 0
    );

    const subtotal = cartItems.reduce(
      (sum, item) => sum + Number(item.subtotal), 0
    );

    updateHeaderBadge(count);
    updateSummary(count, subtotal);
  }

  function updateSummary(count, subtotal) {
    const fee = count > 0 ? deliveryFee : 0;

    cartItemsCount.textContent = count;
    summaryCount.textContent = count;

    subtotalElement.textContent = formatPrice(subtotal);
    deliveryFeeElement.textContent = formatPrice(fee);
    totalElement.textContent = formatPrice(subtotal + fee);

    if (checkoutBtn) {
      checkoutBtn.disabled = count === 0;
    }
  }

async function changeQuantity(cartId, quantity) {
  try {
    const response = await fetch('/api/cart/update', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ cartId, quantity })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'تعذر تحديث الكمية');
    }

    await loadCart();

  } catch (error) {
    console.error(error);

    Swal.fire({
      icon: 'error',
      title: 'حدث خطأ',
      text: error.message
    });
  }
}



 async function removeItem(cartId) {
  const result = await Swal.fire({
    icon: 'warning',
    title: 'حذف المنتج؟',
    text: 'هل أنت متأكدة من حذف هذا المنتج من السلة؟',
    showCancelButton: true,
    confirmButtonText: 'نعم، احذف',
    cancelButtonText: 'إلغاء',
    confirmButtonColor: '#b8860b',
    cancelButtonColor: '#555',
    background: '#141518',
    color: '#ffffff'
  });

  if (!result.isConfirmed) return;

  try {
    const response = await fetch(
      `/api/cart/remove/${encodeURIComponent(cartId)}`,
      { method: 'DELETE' }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'تعذر حذف المنتج');
    }

    await loadCart();

    if (cartItems.length === 0) {
      await Swal.fire({
        icon: 'success',
        title: 'تم حذف المنتج',
        text: 'أصبحت سلتك فارغة.',
        confirmButtonText: 'حسنًا',
        confirmButtonColor: '#b8860b',
        background: '#141518',
        color: '#ffffff'
      });
    }

  } catch (error) {
    console.error(error);

    Swal.fire({
      icon: 'error',
      title: 'حدث خطأ',
      text: error.message,
      background: '#141518',
      color: '#ffffff'
    });
  }
}


if (cartItemsContainer) {
  cartItemsContainer.addEventListener('click', event => {
    const increaseBtn = event.target.closest('.increase-quantity');
    const decreaseBtn = event.target.closest('.decrease-quantity');
    const removeBtn = event.target.closest('.remove-cart-item');

    if (increaseBtn) {
      const cartId = Number(increaseBtn.dataset.id);

      const item = cartItems.find(
        product => Number(product.cart_id) === cartId
      );

      if (item) {
        changeQuantity(cartId, Number(item.quantity) + 1);
      }
    }

    if (decreaseBtn) {
      const cartId = Number(decreaseBtn.dataset.id);

      const item = cartItems.find(
        product => Number(product.cart_id) === cartId
      );

      if (item && Number(item.quantity) > 1) {
        changeQuantity(cartId, Number(item.quantity) - 1);
      }
    }

    if (removeBtn) {
      removeItem(Number(removeBtn.dataset.id));
    }
  });
}
 
  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    })[char]);
  }


  async function initializeCart() {
    await loadSettings();
    await loadCart();
  }

  initializeCart();
});
