let allMenu = [];

const GSAP_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js';
const ST_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js';

const GOLD = '#b8860b';
const GOLD_SOFT = '#bfa071';

function escapeHTML(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}


function renderMenuLoading() {
  const container = document.getElementById('menuContainer');
  if (!container) return;

  container.innerHTML = `
    <section class="menu-section" dir="rtl">

      <div class="menu-heading">
        <div class="skeleton skeleton-subtitle"></div>
        <div class="skeleton skeleton-title"></div>
        <div class="skeleton skeleton-description"></div>
      </div>

      <div class="categories-grid">

        ${Array.from({ length: 4 }, () => `
          <div class="category-skeleton">

            <div class="skeleton skeleton-icon"></div>

            <div class="skeleton skeleton-name"></div>

            <div class="skeleton skeleton-text"></div>

          </div>
        `).join('')}

      </div>

    </section>
  `;
}


function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

async function ensureGsap() {
  try {
    if (!window.gsap) await loadScript(GSAP_SRC);
    if (!window.ScrollTrigger) await loadScript(ST_SRC);
    gsap.registerPlugin(ScrollTrigger);
    return true;
  } catch (e) {
    console.error('GSAP loading error:', e);
    return false;
  }
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}


function injectMenuStyles() {
  if (document.getElementById('menu-anim-styles')) return;

  const style = document.createElement('style');
  style.id = 'menu-anim-styles';

  style.textContent = `
    .menu-card {
      will-change: transform;
      transform-style: preserve-3d;
      transition: border-color .5s ease, box-shadow .6s ease;
    }
    .menu-card:hover {
      border-color: ${GOLD} !important;
      box-shadow: 0 30px 70px -28px rgba(184,134,11,.45);
    }

    .menu-glare {
      position: absolute; inset: 0; z-index: 2;
      pointer-events: none; opacity: 0;
      background: radial-gradient(circle at var(--mx,50%) var(--my,50%),
        rgba(255,226,150,.16), transparent 55%);
      transition: opacity .5s ease;
    }
    .menu-card:hover .menu-glare { opacity: 1; }

    /* غطاء ذهبي يكشف الصورة (Curtain reveal) */
    .menu-curtain {
      position: absolute; inset: 0; z-index: 3;
      background: linear-gradient(135deg, #b8860b, #d9b45a);
      transform-origin: 50% 0%;
      pointer-events: none;
    }

    /* تدرج خفيف أسفل الصورة */
    .menu-media::after {
      content: ''; position: absolute; inset: auto 0 0 0; height: 55%;
      background: linear-gradient(to top, rgba(20,20,20,.85), transparent);
      pointer-events: none; z-index: 1;
    }
    .menu-rating { z-index: 4; backdrop-filter: blur(6px); }

    .menu-title-mask { overflow: hidden; display: block; padding-bottom: 6px; }
    .menu-title-line {
      display: block; height: 2px; width: 70px; margin-top: 12px;
      background: ${GOLD}; transform-origin: right center; /* RTL */
    }

    /* زر الإضافة */
    .add-menu-item-btn {
      position: relative; overflow: hidden;
      transition: background .3s ease, box-shadow .3s ease;
    }
    .add-menu-item-btn:hover { box-shadow: 0 0 0 6px rgba(191,160,113,.18); }
    .add-menu-item-btn:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
    .add-menu-item-btn .btn-icon { display: block; line-height: 1; pointer-events: none; }

    /* حلقة موجية عند الإضافة */
    .menu-ripple {
      position: fixed; z-index: 9999; pointer-events: none;
      width: 36px; height: 36px; border-radius: 50%;
      border: 2px solid ${GOLD_SOFT};
    }
    .menu-burst-dot {
      position: fixed; width: 5px; height: 5px; border-radius: 50%;
      background: ${GOLD_SOFT}; pointer-events: none; z-index: 9999;
    }
  `;
  document.head.appendChild(style);
}

/* ==========================================
   Loading
   ========================================== */
async function loadMenu(currency = 'شيكل') {
  const container = document.getElementById('menuContainer');
  if (!container) return;

  try {
   renderMenuLoading();
    const [response] = await Promise.all([fetch('/api/menu/public'), ensureGsap()]);

    if (!response.ok) throw new Error('فشل جلب الأطباق');

    const data = await response.json();
    if (!Array.isArray(data)) throw new Error('بيانات قائمة الطعام غير صحيحة');

    allMenu = data;
    renderMenu(currency);
  } catch (e) {
    console.error('Error loading menu:', e);
    container.innerHTML = `
      <p style="text-align:center;color:red;padding:20px;">
        تعذّر تحميل الأطباق حالياً.
      </p>`;
  }
}

/* ==========================================
   Render
   ========================================== */
function renderMenu(currency = 'شيكل') {
  const container = document.getElementById('menuContainer');
  if (!container) return;

  if (!Array.isArray(allMenu) || allMenu.length === 0) {
    container.innerHTML = `
      <p style="text-align:center;color:${GOLD};padding:20px;">
        لا توجد أطباق متاحة حالياً.
      </p>`;
    return;
  }

  injectMenuStyles();

  if (window.ScrollTrigger) ScrollTrigger.getAll().forEach(t => t.kill());

  const featuredItems = allMenu.slice(0, 4);

  const html = `
    <div class="menu-section"
      style="max-width:1200px;margin:30px auto;padding:50px 20px;" dir="rtl">

      <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:36px;">
        <div>
          <span class="menu-eyebrow"
            style="color:${GOLD_SOFT};font-size:13px;letter-spacing:2px;display:block;margin-bottom:6px;">
            إبداعات الشيف المبتكرة
          </span>
          <span class="menu-title-mask">
            <h2 class="menu-title" style="font-size:32px;font-weight:700;margin:0;color:#fff;">
              أطباقنا المميزة
            </h2>
          </span>
          <span class="menu-title-line"></span>
        </div>
      </div>

      <div class="menu-grid"
        style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:22px;perspective:1400px;">

        ${featuredItems.map(item => {
          const name = escapeHTML(item.name);

          const imageHTML = item.image
            ? `<img class="menu-img" src="${escapeHTML(item.image)}" alt="${name}" loading="lazy"
                    style="width:100%;height:100%;object-fit:cover;display:block;">`
            : `<div class="menu-img"
                    style="display:flex;align-items:center;justify-content:center;height:100%;font-size:40px;">🍽️</div>`;

          const rating = escapeHTML(item.rating || '4.9');
          const description = escapeHTML(item.description || '');
          const price = item.price ?? 0;

          return `
            <div class="menu-card"
              style="background:#141414;border:1px solid #222;border-radius:14px;overflow:hidden;display:flex;flex-direction:column;position:relative;">

              <span class="menu-glare"></span>

              <div class="menu-media" style="position:relative;height:200px;background:#222;overflow:hidden;">
                ${imageHTML}
                <span class="menu-curtain"></span>
                <span class="menu-rating"
                  style="position:absolute;top:12px;left:12px;background:rgba(0,0,0,0.65);color:#f59e0b;padding:4px 10px;border-radius:20px;font-size:12px;font-weight:bold;">
                  ★ ${rating}
                </span>
              </div>

              <div style="padding:20px;display:flex;flex-direction:column;flex-grow:1;">
                <h3 class="menu-name" style="font-size:18px;font-weight:700;margin:0 0 10px;color:#fff;">
                  ${name}
                </h3>
                <p class="menu-desc" style="color:#999;font-size:13px;margin:0 0 20px;line-height:1.6;flex-grow:1;">
                  ${description}
                </p>

                <div class="menu-footer"
                  style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid #222;padding-top:15px;margin-top:auto;">
                  <span style="color:${GOLD_SOFT};font-size:18px;font-weight:700;">
                    <span class="menu-price" data-price="${escapeHTML(price)}">${escapeHTML(price)}</span>
                    <small style="font-size:12px;">${escapeHTML(currency)}</small>
                  </span>

                  <button type="button" class="add-menu-item-btn"
                    data-item-id="${escapeHTML(item.id)}"
                    style="background:${GOLD_SOFT};color:#000;border:none;width:36px;height:36px;border-radius:50%;font-size:20px;font-weight:bold;cursor:pointer;"
                    aria-label="إضافة ${name} إلى الطلب">
                    <span class="btn-icon">+</span>
                  </button>
                </div>
              </div>
            </div>`;
        }).join('')}

      </div>
    </div>`;

  container.innerHTML = html;

  container.querySelectorAll('.add-menu-item-btn').forEach(button => {
    button.addEventListener('click', async () => {
      const itemId = button.dataset.itemId;
      button.disabled = true;

      try {
        const response = await fetch('/api/cart/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId })
        });

        const data = await response.json();

        if (!response.ok) {
          if (response.status === 401) {
            alert('يرجى تسجيل الدخول أولاً لإضافة المنتجات إلى السلة');
            return;
          }
          throw new Error(data.error || 'تعذرت إضافة المنتج إلى السلة');
        }

        confirmAdd(button);
        flyToCart(button);
        await window.refreshCartBadge();
      } catch (error) {
        console.error('Add to cart error:', error);
        alert(error.message || 'حدث خطأ أثناء إضافة المنتج');
      } finally {
        button.disabled = false;
      }
    });
  });

  animateMenu(container);
}


function animateMenu(container) {
  if (!window.gsap || !window.ScrollTrigger || prefersReducedMotion()) return;

  const eyebrow = container.querySelector('.menu-eyebrow');
  const title = container.querySelector('.menu-title');
  const line = container.querySelector('.menu-title-line');
  const cards = gsap.utils.toArray(container.querySelectorAll('.menu-card'));

  gsap.set(cards, { autoAlpha: 0, y: 60 });
  gsap.set(title, { yPercent: 110 });
  gsap.set(eyebrow, { autoAlpha: 0, y: 10 });
  gsap.set(line, { scaleX: 0 });


  gsap.timeline({
    defaults: { ease: 'expo.out' },
    scrollTrigger: { trigger: container, start: 'top 85%', once: true }
  })
    .to(eyebrow, { autoAlpha: 1, y: 0, duration: 0.8 })
    .to(title, { yPercent: 0, duration: 1.1 }, '-=0.5')
    .to(line, { scaleX: 1, duration: 1, ease: 'power3.inOut' }, '-=0.7');

  
  ScrollTrigger.batch(cards, {
    start: 'top 90%',
    once: true,
    onEnter: batch => {
      batch.forEach((card, i) => {
        const curtain = card.querySelector('.menu-curtain');
        const img = card.querySelector('.menu-img');
        const rating = card.querySelector('.menu-rating');
        const texts = card.querySelectorAll('.menu-name, .menu-desc');
        const footer = card.querySelector('.menu-footer');
        const priceEl = card.querySelector('.menu-price');
        const btn = card.querySelector('.add-menu-item-btn');

        const tl = gsap.timeline({
          delay: i * 0.12,
          defaults: { ease: 'power3.out' },
          onComplete: () => {
            gsap.set(card, { clearProps: 'opacity,visibility,y' });
            setupCardHover(card, img, btn);
          }
        });

        
        tl.to(card, { autoAlpha: 1, y: 0, duration: 1, ease: 'expo.out' }, 0)

       
          .fromTo(curtain, { scaleY: 1 },
            { scaleY: 0, duration: 1, ease: 'expo.inOut', transformOrigin: '50% 100%' }, 0.15)

          
          .fromTo(img, { scale: 1.25 }, { scale: 1, duration: 1.6, ease: 'power2.out' }, 0.15)

         
          .from(rating, { autoAlpha: 0, y: -8, duration: 0.6 }, 0.85)

          
          .from(texts, { autoAlpha: 0, y: 14, duration: 0.7, stagger: 0.08 }, 0.65)

          
          .from(footer, { autoAlpha: 0, y: 10, duration: 0.6 }, 0.9)
          .from(btn, { scale: 0.6, autoAlpha: 0, duration: 0.7, ease: 'back.out(2)' }, 1);

        
        const target = parseFloat(priceEl.dataset.price);
        if (!Number.isNaN(target)) {
          const counter = { v: 0 };
          const decimals = String(priceEl.dataset.price).includes('.') ? 2 : 0;

          tl.to(counter, {
            v: target,
            duration: 1,
            ease: 'power2.out',
            onUpdate: () => { priceEl.textContent = counter.v.toFixed(decimals); },
            onComplete: () => { priceEl.textContent = priceEl.dataset.price; }
          }, 0.8);
        }
      });
    }
  });
}


function setupCardHover(card, img, btn) {
  if (!window.matchMedia('(hover: hover)').matches) return;

  gsap.set(card, { transformPerspective: 1000 });

  const rotX = gsap.quickTo(card, 'rotationX', { duration: 0.7, ease: 'power3.out' });
  const rotY = gsap.quickTo(card, 'rotationY', { duration: 0.7, ease: 'power3.out' });
  const lift = gsap.quickTo(card, 'y', { duration: 0.7, ease: 'power3.out' });
  const imgX = gsap.quickTo(img, 'x', { duration: 0.9, ease: 'power3.out' });
  const imgY = gsap.quickTo(img, 'y', { duration: 0.9, ease: 'power3.out' });
  const btnX = gsap.quickTo(btn, 'x', { duration: 0.5, ease: 'power3.out' });
  const btnY = gsap.quickTo(btn, 'y', { duration: 0.5, ease: 'power3.out' });

  card.addEventListener('mouseenter', () => {
    lift(-8);
    gsap.to(img, { scale: 1.08, duration: 1.2, ease: 'power3.out', overwrite: 'auto' });
  });

  card.addEventListener('mousemove', e => {
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;

    rotY((x - 0.5) * 7);
    rotX((0.5 - y) * 7);
    imgX((0.5 - x) * 14);
    imgY((0.5 - y) * 10);

    card.style.setProperty('--mx', `${x * 100}%`);
    card.style.setProperty('--my', `${y * 100}%`);

    const b = btn.getBoundingClientRect();
    const dx = e.clientX - (b.left + b.width / 2);
    const dy = e.clientY - (b.top + b.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist < 80) {
      btnX(dx * 0.3);
      btnY(dy * 0.3);
    } else {
      btnX(0);
      btnY(0);
    }
  });

  card.addEventListener('mouseleave', () => {
    rotX(0); rotY(0); lift(0);
    imgX(0); imgY(0);
    btnX(0); btnY(0);
    gsap.to(img, { scale: 1, duration: 1.2, ease: 'power3.out', overwrite: 'auto' });
  });
}


function confirmAdd(button) {
  if (!window.gsap || prefersReducedMotion()) return;

  const icon = button.querySelector('.btn-icon');
  const rect = button.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;


  gsap.timeline()
    .to(icon, { scale: 0, rotation: 90, duration: 0.18, ease: 'power2.in',
      onComplete: () => { icon.textContent = '✓'; } })
    .to(icon, { scale: 1, rotation: 0, duration: 0.45, ease: 'back.out(2.5)' })
    .to(icon, { scale: 0, duration: 0.18, ease: 'power2.in', delay: 0.7,
      onComplete: () => { icon.textContent = '+'; } })
    .to(icon, { scale: 1, duration: 0.35, ease: 'back.out(2)' });

  // حلقة موجية
  const ring = document.createElement('span');
  ring.className = 'menu-ripple';
  ring.style.left = `${cx - 18}px`;
  ring.style.top = `${cy - 18}px`;
  document.body.appendChild(ring);

  gsap.fromTo(ring,
    { scale: 1, opacity: 0.9 },
    { scale: 2.6, opacity: 0, duration: 0.8, ease: 'power2.out', onComplete: () => ring.remove() });


  const count = 8;
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('span');
    dot.className = 'menu-burst-dot';
    dot.style.left = `${cx - 2.5}px`;
    dot.style.top = `${cy - 2.5}px`;
    document.body.appendChild(dot);

    const angle = (Math.PI * 2 * i) / count;
    const dist = 28 + Math.random() * 18;

    gsap.to(dot, {
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      scale: 0,
      opacity: 0,
      duration: 0.7,
      ease: 'power3.out',
      onComplete: () => dot.remove()
    });
  }
}

const CART_SELECTOR = '[data-cart]';

function getCartEl() {
  return document.querySelector(CART_SELECTOR);
}

async function updateCartBadge() {
  try {
    const response = await fetch('/api/cart/count');

    if (!response.ok) {
      if (response.status === 401) { setCartBadge(0); return; }
      throw new Error('Failed to load cart');
    }

    const data = await response.json();
    setCartBadge(data.count || 0);
  } catch (error) {
    console.error('Update cart badge error:', error);
  }
}

function setCartBadge(count) {
  const cartEl = getCartEl();
  if (!cartEl) return;

  let badge = cartEl.querySelector('.cart-badge');

  if (!badge) {
    if (getComputedStyle(cartEl).position === 'static') cartEl.style.position = 'relative';

    badge = document.createElement('span');
    badge.className = 'cart-badge';
    badge.style.cssText =
      'position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 5px;' +
      `border-radius:9px;background:${GOLD};color:#000;font-size:11px;font-weight:700;` +
      'display:flex;align-items:center;justify-content:center;pointer-events:none;';
    cartEl.appendChild(badge);
  }

  const prev = parseInt(badge.textContent, 10) || 0;
  badge.textContent = count;
  badge.style.display = count > 0 ? 'flex' : 'none';

  
  if (window.gsap && !prefersReducedMotion() && count > prev) {
    gsap.fromTo(badge, { scale: 1.6 }, { scale: 1, duration: 0.6, ease: 'back.out(3)' });
  }
}

function flyToCart(button) {
  const cartEl = getCartEl();
  if (!window.gsap || !cartEl || prefersReducedMotion()) return;

  const card = button.closest('.menu-card');
  const source = card && card.querySelector('.menu-img');
  if (!source) return;

  const from = source.getBoundingClientRect();
  const to = cartEl.getBoundingClientRect();

  const size = 70;
  const startX = from.left + from.width / 2;
  const startY = from.top + from.height / 2;
  const endX = to.left + to.width / 2;
  const endY = to.top + to.height / 2;

 
  const ctrlX = (startX + endX) / 2;
  const ctrlY = Math.min(startY, endY) - 120;

  const ghost = document.createElement('div');
  ghost.style.cssText =
    `position:fixed;z-index:9999;pointer-events:none;border-radius:50%;overflow:hidden;` +
    `width:${size}px;height:${size}px;left:${-size / 2}px;top:${-size / 2}px;` +
    `border:2px solid ${GOLD};background:#222;display:flex;align-items:center;` +
    `justify-content:center;font-size:30px;box-shadow:0 10px 30px rgba(0,0,0,.5);`;

  if (source.tagName === 'IMG') {
    ghost.innerHTML =
      `<img src="${escapeHTML(source.src)}" style="width:100%;height:100%;object-fit:cover;">`;
  } else {
    ghost.textContent = '🍽️';
  }

  document.body.appendChild(ghost);

  const state = { t: 0 };

  gsap.set(ghost, { x: startX, y: startY, scale: 0.5, opacity: 0 });

  gsap.timeline({
    onComplete: () => {
      ghost.remove();
      gsap.fromTo(cartEl,
        { scale: 1.18 },
        { scale: 1, duration: 0.6, ease: 'back.out(3)' });
    }
  })
    .to(ghost, { scale: 1, opacity: 1, duration: 0.25, ease: 'power2.out' }, 0)
    .to(state, {
      t: 1,
      duration: 1,
      ease: 'power2.inOut',
      onUpdate: () => {
        const t = state.t;
        const u = 1 - t;
       
        gsap.set(ghost, {
          x: u * u * startX + 2 * u * t * ctrlX + t * t * endX,
          y: u * u * startY + 2 * u * t * ctrlY + t * t * endY
        });
      }
    }, 0.1)
    .to(ghost, { scale: 0.2, rotation: 200, duration: 0.8, ease: 'power2.in' }, 0.3)
    .to(ghost, { opacity: 0, duration: 0.2 }, 0.9);
}


document.addEventListener('DOMContentLoaded', () => {
  loadMenu('شيكل');
  updateCartBadge();

  const observer = new MutationObserver(() => {
    if (getCartEl()) {
      updateCartBadge();
      observer.disconnect();
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
});