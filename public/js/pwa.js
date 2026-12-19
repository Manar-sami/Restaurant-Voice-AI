
let deferredPrompt = null;

const STORAGE_KEY = "alsham_install_dismissed";
const DISMISS_DAYS = 7;

const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const isStandalone =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

function wasDismissed() {
  const dismissedAt = localStorage.getItem(STORAGE_KEY);

  if (!dismissedAt) return false;

  const daysPassed =
    (Date.now() - Number(dismissedAt)) / (1000 * 60 * 60 * 24);

  if (daysPassed >= DISMISS_DAYS) {
    localStorage.removeItem(STORAGE_KEY);
    return false;
  }

  return true;
}

function createInstallModal() {
  if (document.querySelector(".pwa-modal")) return;

  const modal = document.createElement("div");

  modal.className = "pwa-modal";

  modal.innerHTML = `
    <div class="pwa-overlay"></div>

    <div class="pwa-card">

      <button class="pwa-close" aria-label="إغلاق">
        <i class="fa-solid fa-xmark"></i>
      </button>

      <div class="pwa-logo">
        <img src="/images/icon-512.png" alt="مطعم الشام">
      </div>

      <span class="pwa-subtitle">تجربة الشام بين يديك</span>

      <h2>مطعم الشام أصبح أقرب إليك</h2>

      <p>
        ثبّت تطبيقنا على شاشتك الرئيسية واستمتع
        بتجربة طلب أسهل وأسرع في أي وقت.
      </p>

      <div class="pwa-features">
        <div>
          <i class="fa-solid fa-bolt"></i>
          <span>وصول سريع</span>
        </div>

        <div>
          <i class="fa-solid fa-microphone"></i>
          <span>طلب صوتي</span>
        </div>

        <div>
          <i class="fa-solid fa-utensils"></i>
          <span>قائمة طعامك</span>
        </div>
      </div>

      <button class="pwa-install-btn">
        <i class="fa-solid fa-download"></i>
        <span>إضافة إلى الشاشة الرئيسية</span>
      </button>

      <p class="pwa-ios-hint" hidden>
        اضغطي على زر المشاركة في Safari،
        ثم اختاري «إضافة إلى الشاشة الرئيسية».
      </p>

      <button class="pwa-later">
        ربما لاحقاً
      </button>

      <div class="pwa-footer">
        <i class="fa-solid fa-crown"></i>
        أصالة المطبخ الشامي في كل لقمة
      </div>

    </div>
  `;

  document.body.appendChild(modal);

  const installButton = modal.querySelector(".pwa-install-btn");
  const laterButton = modal.querySelector(".pwa-later");
  const closeButton = modal.querySelector(".pwa-close");
  const overlay = modal.querySelector(".pwa-overlay");
  const iosHint = modal.querySelector(".pwa-ios-hint");

  if (isIOS) {
    iosHint.hidden = false;
    installButton.innerHTML = `
      <i class="fa-solid fa-share-nodes"></i>
      <span>طريقة إضافة التطبيق</span>
    `;
  }

  installButton.addEventListener("click", async () => {
    if (isIOS) {
      iosHint.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
      return;
    }

    if (!deferredPrompt) return;

    deferredPrompt.prompt();

    const choice = await deferredPrompt.userChoice;

    if (choice.outcome === "accepted") {
      modal.remove();
    }

    deferredPrompt = null;
  });

  function dismissModal() {
    localStorage.setItem(STORAGE_KEY, Date.now().toString());
    modal.classList.remove("pwa-visible");

    setTimeout(() => modal.remove(), 300);
  }

  laterButton.addEventListener("click", dismissModal);
  closeButton.addEventListener("click", dismissModal);
  overlay.addEventListener("click", dismissModal);

  requestAnimationFrame(() => {
    modal.classList.add("pwa-visible");
  });
}

function showInstallPrompt() {
  if (isStandalone || wasDismissed()) return;

  if (isIOS || deferredPrompt) {
    setTimeout(createInstallModal, 1200);
  }
}

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredPrompt = event;
  showInstallPrompt();
});

window.addEventListener("appinstalled", () => {
  deferredPrompt = null;
  document.querySelector(".pwa-modal")?.remove();
  localStorage.removeItem(STORAGE_KEY);
});

if (isIOS) {
  showInstallPrompt();
} else {
  window.addEventListener("load", () => {
    setTimeout(() => {
      showInstallPrompt();
    }, 1500);
  });
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js")
      .catch(error => {
        console.error("Service Worker Error:", error);
      });
  });
}
