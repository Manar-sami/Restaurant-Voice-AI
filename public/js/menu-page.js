
document.addEventListener('DOMContentLoaded', () => {
     
    
    const API = {
        menu: '/api/menu/public',
        addToCart: '/api/cart/add',
        cartCount: '/api/cart/count'
    };

    const CURRENCY = 'شيكل';

    const FALLBACK_IMAGE =
        'https://placehold.co/700x500/191a1e/d6b36b?text=Al+Sham';

 const ITEMS_PER_PAGE = 6;
let currentPage = 1;

let allMenu = [];
let activeCategory = 'all';
let selectedDish = null;
let toastTimer;



    function escapeHTML(value = '') {
        return String(value).replace(/[&<>"']/g, char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        }[char]));
    }


    function formatPrice(price) {
        return `${Number(price || 0).toLocaleString('ar')} ${CURRENCY}`;
    }


 
    function getImagePath(path) {
        if (!path) return FALLBACK_IMAGE;

        if (path.startsWith('http://') || path.startsWith('https://')) {
            return path;
        }

        return path.startsWith('/') ? path : `/${path}`;
    }


  
  async function loadMenu() {
    const menuGrid = document.getElementById('menuGrid');

    menuGrid.innerHTML = `
        <div class="menu-loading">
            <div class="loading-spinner"></div>
            <p>نحضّر لك أشهى الأطباق...</p>
            <span>يرجى الانتظار قليلاً</span>
        </div>
    `;

    try {
        const response = await fetch(API.menu);

        if (!response.ok) {
            throw new Error('فشل تحميل قائمة الطعام');
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error('بيانات القائمة غير صحيحة');
        }

        allMenu = data;

        buildCategories();
        renderMenu();

    } catch (error) {
        console.error('Menu Error:', error);

        menuGrid.innerHTML = `
            <div class="empty-message">
                <i class="fa-solid fa-triangle-exclamation"></i>
                <p>تعذر تحميل قائمة الطعام.</p>
                <button class="category-btn" id="retryMenu">
                    إعادة المحاولة
                </button>
            </div>
        `;

        document.getElementById('retryMenu')
            ?.addEventListener('click', loadMenu);
    }
}

    function buildCategories() {

        const categoriesContainer =
            document.getElementById('categoryList');

      
        const categories = [
            ...new Set(
                allMenu
                    .map(item => item.category)
                    .filter(Boolean)
            )
        ];

        categoriesContainer.innerHTML = `
            <button
                class="category-btn active"
                type="button"
                data-category="all">
                كل الأطباق
            </button>

            ${categories.map(category => `
                <button
                    class="category-btn"
                    type="button"
                    data-category="${escapeHTML(category)}">
                    ${escapeHTML(category)}
                </button>
            `).join('')}
        `;

        categoriesContainer
            .querySelectorAll('[data-category]')
            .forEach(button => {

                button.addEventListener('click', () => {

                    activeCategory = button.dataset.category;

                    categoriesContainer
                        .querySelectorAll('.category-btn')
                        .forEach(item => {
                            item.classList.toggle(
                                'active',
                                item === button
                            );
                        });
                    currentPage = 1;
                    renderMenu();
                });
            });
    }



    function getFilteredMenu() {

        const searchValue = document
            .getElementById('menuSearch')
            .value
            .trim()
            .toLocaleLowerCase('ar');

        const sortValue =
            document.getElementById('menuSort').value;

        let filtered = allMenu.filter(item => {

            const categoryMatch =
                activeCategory === 'all' ||
                item.category === activeCategory;

            const searchableText = `
                ${item.name || ''}
                ${item.description || ''}
                ${item.category || ''}
            `.toLocaleLowerCase('ar');

            const searchMatch =
                searchableText.includes(searchValue);

            return categoryMatch && searchMatch;
        });


 
        if (sortValue === 'low') {

            filtered.sort((a, b) =>
                Number(a.price) - Number(b.price)
            );

        } else if (sortValue === 'high') {

            filtered.sort((a, b) =>
                Number(b.price) - Number(a.price)
            );

        } else if (sortValue === 'name') {

            filtered.sort((a, b) =>
                String(a.name).localeCompare(
                    String(b.name),
                    'ar'
                )
            );
        }

        return filtered;
    }



  function renderMenu() {

    const menuGrid = document.getElementById('menuGrid');

    const filteredMenu = getFilteredMenu();

 
    const totalPages = Math.ceil(
        filteredMenu.length / ITEMS_PER_PAGE
    );

    
    if (totalPages === 0) {
        currentPage = 1;
    } else if (currentPage > totalPages) {
        currentPage = totalPages;
    }

    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;

    const endIndex = startIndex + ITEMS_PER_PAGE;

    const currentItems = filteredMenu.slice(
        startIndex,
        endIndex
    );

  
    document.getElementById('itemsCount').textContent =
        `عرض ${filteredMenu.length} طبق`;

    document.getElementById('clearSearch').hidden =
        !document.getElementById('menuSearch').value;

  
    if (filteredMenu.length === 0) {

        menuGrid.innerHTML = `
            <div class="empty-message">
                <i class="fa-solid fa-utensils"></i>
                <p>لا توجد أطباق تطابق بحثك.</p>
            </div>
        `;

        document.getElementById('pagination').innerHTML = '';

        return;
    }

   
    menuGrid.innerHTML = currentItems.map(item => {

        const image = getImagePath(item.image);

        return `
            <article class="menu-card">

                <div class="card-image">

                    <img
                        src="${escapeHTML(image)}"
                        alt="${escapeHTML(item.name)}"
                        loading="lazy"
                        onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'"
                    >

                    <span class="card-category">
                        ${escapeHTML(item.category || '')}
                    </span>

                    <div class="card-flags">

                        ${item.is_vegetarian ? `
                            <span class="card-flag vegetarian">
                                <i class="fa-solid fa-leaf"></i>
                                نباتي
                            </span>
                        ` : ''}

                        ${item.is_spicy ? `
                            <span class="card-flag spicy">
                                <i class="fa-solid fa-pepper-hot"></i>
                                حار
                            </span>
                        ` : ''}

                    </div>

                </div>

                <div class="card-body">

                    <div class="card-title-row">
                        <h3>${escapeHTML(item.name)}</h3>

                        <span class="card-price">
                            ${formatPrice(item.price)}
                        </span>
                    </div>

                    <p class="card-description">
                        ${escapeHTML(
                            item.description ||
                            'طبق شهي من مطعم الشام.'
                        )}
                    </p>

                    <div class="card-actions">

                        <button
                            class="details-btn"
                            type="button"
                            data-details="${Number(item.id)}">

                            التفاصيل والإضافات
                            <i class="fa-solid fa-angle-left"></i>

                        </button>

                        <button
                            class="quick-add"
                            type="button"
                            data-add="${Number(item.id)}">

                            <i class="fa-solid fa-plus"></i>

                        </button>

                    </div>

                </div>

            </article>
        `;

    }).join('');


    menuGrid.querySelectorAll('[data-details]')
        .forEach(button => {

            button.addEventListener('click', () => {

                openDishDetails(Number(button.dataset.details));

            });
        });


    menuGrid.querySelectorAll('[data-add]')
        .forEach(button => {

            button.addEventListener('click', () => {

                addToCart(Number(button.dataset.add));

            });
        });


  
    renderPagination(totalPages);
}



function renderPagination(totalPages) {

    const pagination = document.getElementById('pagination');

    if (totalPages <= 1) {
        pagination.innerHTML = '';
        return;
    }

    let buttons = '';

  
    buttons += `
        <button
            class="page-btn"
            data-page="${currentPage - 1}"
            ${currentPage === 1 ? 'disabled' : ''}>
            <i class="fa-solid fa-chevron-right"></i>
        </button>
    `;

    // Page numbers
    for (let page = 1; page <= totalPages; page++) {

        buttons += `
            <button
                class="page-btn ${page === currentPage ? 'active' : ''}"
                data-page="${page}">
                ${page}
            </button>
        `;
    }

    buttons += `
        <button
            class="page-btn"
            data-page="${currentPage + 1}"
            ${currentPage === totalPages ? 'disabled' : ''}>
            <i class="fa-solid fa-chevron-left"></i>
        </button>
    `;

    pagination.innerHTML = buttons;

 
    pagination.querySelectorAll('[data-page]')
        .forEach(button => {

            button.addEventListener('click', () => {

                const newPage = Number(button.dataset.page);

                if (
                    newPage < 1 ||
                    newPage > totalPages ||
                    newPage === currentPage
                ) {
                    return;
                }

                currentPage = newPage;

                renderMenu();

             
                document.getElementById('menuSection')
                    .scrollIntoView({
                        behavior: 'smooth',
                        block: 'start'
                    });

            });
        });
}
    
    function openDishDetails(id) {

        const dish = allMenu.find(
            item => Number(item.id) === id
        );

        if (!dish) return;

        selectedDish = dish;


        document.getElementById('modalImage').src =
            getImagePath(dish.image);

        document.getElementById('modalImage').alt =
            dish.name || '';

        document.getElementById('modalName').textContent =
            dish.name || '';

        document.getElementById('modalDescription').textContent =
            dish.description || '';

        document.getElementById('modalCategory').textContent =
            dish.category || '';

        document.getElementById('modalAllergens').textContent =
            dish.allergens
                ? `مسببات الحساسية: ${dish.allergens}`
                : '';


      
        const variants = dish.variants || [];

        const variantSection =
            document.getElementById('variantSection');

        const variantOptions =
            document.getElementById('variantOptions');

        variantSection.hidden = variants.length === 0;

        variantOptions.innerHTML = variants.map(
            (variant, index) => `

                <div class="option-row">

                    <label>
                        <input
                            type="radio"
                            name="dishVariant"
                            value="${index}"
                            ${index === 0 ? 'checked' : ''}
                        >

                        ${escapeHTML(variant.name)}
                    </label>

                    <span class="option-extra">
                        ${Number(variant.priceDelta) > 0 ? '+' : ''}
                        ${formatPrice(variant.priceDelta)}
                    </span>

                </div>

            `
        ).join('');


       
        const modifiers = dish.modifiers || [];

        const modifierSection =
            document.getElementById('modifierSection');

        const modifierOptions =
            document.getElementById('modifierOptions');

        modifierSection.hidden = modifiers.length === 0;

        modifierOptions.innerHTML = modifiers.map(
            (modifier, index) => `

                <div class="option-row">

                    <label>
                        <input
                            type="checkbox"
                            name="dishModifier"
                            value="${index}"
                        >

                        ${escapeHTML(modifier.name)}
                    </label>

                    <span class="option-extra">
                        ${Number(modifier.price) > 0 ? '+' : ''}
                        ${formatPrice(modifier.price)}
                    </span>

                </div>

            `
        ).join('');


        updateModalPrice();

        document.getElementById('dishModal')
            .classList.add('open');

        document.body.style.overflow = 'hidden';
    }



    function updateModalPrice() {

        if (!selectedDish) return;

        let total = Number(selectedDish.price || 0);


        
        const selectedVariant =
            document.querySelector(
                'input[name="dishVariant"]:checked'
            );

        if (selectedVariant) {

            const variant =
                selectedDish.variants[
                    Number(selectedVariant.value)
                ];

            total += Number(variant?.priceDelta || 0);
        }


        const selectedModifiers =
            document.querySelectorAll(
                'input[name="dishModifier"]:checked'
            );

        selectedModifiers.forEach(input => {

            const modifier =
                selectedDish.modifiers[
                    Number(input.value)
                ];

            total += Number(modifier?.price || 0);
        });


        document.getElementById('modalPrice').textContent =
            formatPrice(total);
    }


    function closeModal() {

        document.getElementById('dishModal')
            .classList.remove('open');

        document.body.style.overflow = '';

        selectedDish = null;
    }


 async function addToCart(itemId, variant = null, modifiers = []) {
    try {
        const response = await fetch(API.addToCart, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                itemId,
                variant,
                modifiers
            })
        });

        const result = await response.json().catch(() => ({}));

        if (response.status === 401) {
            showToast('يرجى تسجيل الدخول أولاً لإضافة المنتجات للسلة.');
            return;
        }

        if (!response.ok) {
            throw new Error(
                result.message || 'تعذرت إضافة المنتج للسلة'
            );
        }

        showToast(result.message || 'تمت إضافة المنتج للسلة بنجاح');

        await updateCartBadge();

    } catch (error) {
        console.error('Add to cart error:', error);
        showToast(error.message || 'حدث خطأ أثناء الإضافة للسلة');
    }
}

  
    async function updateCartBadge() {

        try {

            const response = await fetch(API.cartCount);

            if (!response.ok) return;

            const data = await response.json();

            const count = Number(data.count || 0);


            // عدّل المحددات حسب عنصر السلة الموجود في الهيدر
            document.querySelectorAll('[data-cart]').forEach(element => {

                let badge = element.querySelector('.cart-badge');

                if (!badge) {

                    badge = document.createElement('span');

                    badge.className = 'cart-badge';

                    element.appendChild(badge);
                }

                badge.textContent = count;

                badge.style.display =
                    count > 0 ? 'inline-flex' : 'none';
            });

        } catch (error) {

            console.error('Cart badge error:', error);
        }
    }




    function showToast(message) {

        const toast = document.getElementById('menuToast');

        toast.textContent = message;

        toast.classList.add('show');

        clearTimeout(toastTimer);

        toastTimer = setTimeout(() => {

            toast.classList.remove('show');

        }, 2800);
    }


   
 document.getElementById('menuSearch')
    .addEventListener('input', () => {

        currentPage = 1;
        renderMenu();

    });


   document.getElementById('clearSearch')
    .addEventListener('click', () => {

        document.getElementById('menuSearch').value = '';

        currentPage = 1;
        renderMenu();

        document.getElementById('menuSearch').focus();

    });

 
  document.getElementById('menuSort')
    .addEventListener('change', () => {

        currentPage = 1;
        renderMenu();

    });

  
    document.getElementById('dishModal')
        .addEventListener('click', event => {

            if (event.target.closest('[data-close-modal]')) {
                closeModal();
            }
        });


    document.addEventListener('keydown', event => {

        if (event.key === 'Escape') {
            closeModal();
        }
    });


    document.getElementById('variantOptions')
        .addEventListener('change', updateModalPrice);


    document.getElementById('modifierOptions')
        .addEventListener('change', updateModalPrice);



document.getElementById('modalAddButton')
    .addEventListener('click', async () => {

        if (!selectedDish) return;

        const itemId = Number(selectedDish.id);

     
        const variantInput = document.querySelector(
            'input[name="dishVariant"]:checked'
        );

        const variant = variantInput
            ? selectedDish.variants?.[Number(variantInput.value)] || null
            : null;

        
        const modifierInputs = [
            ...document.querySelectorAll(
                'input[name="dishModifier"]:checked'
            )
        ];

        const modifiers = modifierInputs
            .map(input =>
                selectedDish.modifiers?.[Number(input.value)]
            )
            .filter(Boolean);

        closeModal();

        await addToCart(itemId, variant, modifiers);
    });

   

    loadMenu();

    updateCartBadge();



    window.refreshCartBadge = updateCartBadge;

});