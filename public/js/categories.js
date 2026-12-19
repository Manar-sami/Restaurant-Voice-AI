
let allCategories = [];
let showAllCategories = false;

const INITIAL_CATEGORIES_COUNT = 4;

function renderCategoriesLoading() {
  const container = document.getElementById('categoriesContainer');
  if (!container) return;

  container.innerHTML = `
    <section class="categories-section" dir="rtl">

      <div class="categories-heading">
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

async function loadCategories() {
  const container = document.getElementById('categoriesContainer');
  if (!container) return;


  try {
    renderCategoriesLoading();

    const response = await fetch('/api/categories/public');

    if (!response.ok) {
      throw new Error('فشل جلب التصنيفات');
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error('بيانات التصنيفات غير صحيحة');
    }

    allCategories = data;
    renderCategories();

  } catch (error) {
    console.error('Error loading categories:', error);

    container.innerHTML = `
      <p class="categories-error">
        تعذّر تحميل التصنيفات حالياً.
      </p>
    `;
  }


}

function renderCategories() {
  const container = document.getElementById('categoriesContainer');
  if (!container) return;

  if (!allCategories.length) {
    container.innerHTML = `
      <p class="categories-empty">
        لا توجد تصنيفات متاحة حالياً.
      </p>
    `;
    return;
  }

  const visibleCategories = showAllCategories
    ? allCategories
    : allCategories.slice(0, INITIAL_CATEGORIES_COUNT);

  const html = `
    <section class="categories-section" dir="rtl">

      <div class="categories-heading">

        <span class="categories-subtitle">
          <span></span>
          اكتشف عالم النكهات
          <span></span>
        </span>

        <h2>أقسام <span>قائمة الطعام</span></h2>

        <p>
          اكتشف تشكيلة مميزة من أشهى المأكولات المحضّرة بعناية.
        </p>

      </div>

      <div class="categories-grid">

        ${visibleCategories.map((cat, index) => {
          const icon = cat.icon || 'fa-solid fa-utensils';
          const description = cat.description || 'اكتشف أشهى الخيارات';

          return `
            <div
              class="category-card"
              data-category-name="${escapeCategoryText(cat.name)}"
              style="--card-index:${index}"
            >

              <div class="category-icon">
                <i class="${escapeCategoryText(icon)}"></i>
              </div>

              <h3>${escapeCategoryText(cat.name)}</h3>

              <p>${escapeCategoryText(description)}</p>

           

            </div>
          `;
        }).join('')}

      </div>

      ${allCategories.length > INITIAL_CATEGORIES_COUNT ? `
        <button class="categories-toggle" id="categoriesToggle">

          ${showAllCategories
            ? 'عرض أقل'
            : 'عرض جميع التصنيفات'
          }

          <i class="fa-solid ${showAllCategories
            ? 'fa-chevron-up'
            : 'fa-chevron-down'
          }"></i>

        </button>
      ` : ''}

    </section>
  `;

  container.innerHTML = html;

  container.querySelectorAll('.category-card').forEach(card => {
    card.addEventListener('click', () => {
      const categoryName = card.dataset.categoryName;
      const menuSection = document.getElementById('menuSection');

      if (menuSection) {
        menuSection.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }

      if (typeof filterMenuByCategory === 'function') {
        filterMenuByCategory(categoryName);
      }
    });
  });

  const toggleButton = document.getElementById('categoriesToggle');

  if (toggleButton) {
    toggleButton.addEventListener('click', () => {
      showAllCategories = !showAllCategories;
      renderCategories();
    });
  }
}

function escapeCategoryText(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

document.addEventListener('DOMContentLoaded', () => {
  loadCategories();
});