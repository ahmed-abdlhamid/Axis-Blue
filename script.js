'use strict';

const root = document.documentElement;
const english = root.lang === 'en';
const arabicCopy = value => String(value).replace(/مسبحك/g,'حمام السباحة').replace(/للمسبح/g,'لحمام السباحة').replace(/بالمسبح/g,'بحمام السباحة').replace(/المسبح/g,'حمام السباحة').replace(/مسبح/g,'حمام السباحة');
const text = (ar, en) => english ? en : arabicCopy(ar);
const pageFile = name => `${english ? 'en-' : ''}${name}.html`;
const escapeHTML = value => String(value).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const savePreference = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Local files may restrict storage. */ } };

const menu = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#navigation');
function closeMenu() {
  menu.setAttribute('aria-expanded', 'false');
  navigation.classList.remove('is-open');
}
menu.addEventListener('click', () => {
  const expanded = menu.getAttribute('aria-expanded') !== 'true';
  menu.setAttribute('aria-expanded', String(expanded));
  navigation.classList.toggle('is-open', expanded);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
});
document.addEventListener('click', event => {
  if (!event.target.closest('.header-inner')) closeMenu();
});
matchMedia('(min-width: 1001px)').addEventListener('change', closeMenu);

const themeSwitches = document.querySelectorAll('.theme-toggle');
function reflectTheme() {
  const first = themeSwitches[0];
  if (!first) return;
  const label = root.dataset.theme === 'dark' ? first.dataset.lightLabel : first.dataset.darkLabel;
  themeSwitches.forEach(btn => {
    btn.setAttribute('aria-label', label);
    btn.title = label;
  });
  document.querySelector('meta[name="theme-color"]').content = root.dataset.theme === 'dark' ? '#101d2d' : '#2F5278';
}
reflectTheme();
themeSwitches.forEach(btn => btn.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  savePreference('axis-theme', root.dataset.theme);
  reflectTheme();
}));
document.querySelectorAll('.language-toggle').forEach(btn => btn.addEventListener('click', event => {
  const target = event.currentTarget.dataset.alternate;
  savePreference('axis-language', english ? 'ar' : 'en');
  try { sessionStorage.setItem('axis-scroll-y', String(Math.round(window.scrollY || 0))); } catch {}
  const alternate = new URL(target + location.search + location.hash, location.href);
  if (location.protocol === 'file:') alternate.searchParams.set('theme', root.dataset.theme);
  location.href = alternate.href;
}));
// file:// storage can differ between documents; carry the theme through local page links.
document.addEventListener('click', event => {
  const link = event.target.closest('a[href]');
  if (!link || location.protocol !== 'file:') return;
  const destination = new URL(link.href);
  if (destination.protocol === 'file:' && destination.pathname.endsWith('.html')) {
    destination.searchParams.set('theme', root.dataset.theme);
    link.href = destination.href;
  }
});
// The selected language is preserved by translated page links, including catalog queries.

// Warm only local documents the visitor is about to open; normal links stay native.
const warmedDocuments = new Set();
function warmDocument(event) {
  if (!/^https?:$/.test(location.protocol) || navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '')) return;
  const link = event.target.closest('a[href],.language-toggle');
  if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
  const url = new URL(link.dataset.alternate || link.href, location.href);
  if (url.origin !== location.origin || !url.pathname.endsWith('.html') || url.pathname === location.pathname || warmedDocuments.has(url.pathname)) return;
  warmedDocuments.add(url.pathname);
  const preload = document.createElement('link');
  preload.rel = 'prefetch';
  preload.href = url.origin + url.pathname;
  document.head.append(preload);
}
document.addEventListener('pointerover', warmDocument, {passive:true});
document.addEventListener('focusin', warmDocument);

const products = window.AXIS_CATALOG || [];
const categories = window.AXIS_CATEGORIES || [];
const params = new URLSearchParams(location.search);
const categoryName = category => category ? category[english ? 2 : 1] : text('جميع المنتجات', 'All products');
const productName = product => english ? product.nameEn : product.name;
const formatPrice = value => `${Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${text('ج.م', 'EGP')}`;

// ===== Shopping cart (localStorage) =====
const CART_KEY = 'axis-cart';
function readCart() {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(item => item && item.id && Number(item.qty) > 0 && Number(item.price) > 0) : [];
  } catch {
    return [];
  }
}
function writeCart(items) {
  savePreference(CART_KEY, JSON.stringify(items));
  updateCartUI();
}
function addToCart(product, qty = 1) {
  if (!product || !(Number(product.price) > 0)) return;
  const items = readCart();
  const existing = items.find(item => item.id === product.id);
  if (existing) {
    existing.qty = Math.min(99, existing.qty + qty);
    existing.price = Number(product.price);
  } else {
    items.push({
      id: product.id,
      code: product.code || '',
      name: product.name,
      nameEn: product.nameEn,
      image: product.image,
      price: Number(product.price),
      qty: Math.min(99, qty)
    });
  }
  writeCart(items);
  const toggle = document.querySelector('#cart-toggle');
  if (toggle) {
    toggle.classList.remove('cart-bump');
    void toggle.offsetWidth;
    toggle.classList.add('cart-bump');
  }
}

const cartToggle = document.querySelector('#cart-toggle');
const cartDrawer = document.querySelector('#cart-drawer');
const cartBackdrop = document.querySelector('#cart-backdrop');
const cartClose = document.querySelector('#cart-close');
const cartCount = document.querySelector('#cart-count');
const cartItemsEl = document.querySelector('#cart-items');
const cartEmptyEl = document.querySelector('#cart-empty');
const cartFooterEl = document.querySelector('#cart-footer');
const cartSubtotalEl = document.querySelector('#cart-subtotal');
const cartViewEl = document.querySelector('#cart-view');
const checkoutForm = document.querySelector('#checkout-form');
const checkoutError = document.querySelector('#checkout-error');
const checkoutSubmit = document.querySelector('#checkout-submit');

function showCartView() {
  if (!cartViewEl || !checkoutForm) return;
  cartViewEl.hidden = false;
  checkoutForm.hidden = true;
  const backBtn = document.querySelector('#checkout-back');
  if (backBtn) backBtn.hidden = true;
  if (cartFooterEl) cartFooterEl.hidden = readCart().length === 0;
  if (checkoutError) checkoutError.hidden = true;
}

function showCheckoutView() {
  if (!cartViewEl || !checkoutForm || readCart().length === 0) return;
  cartViewEl.hidden = true;
  if (cartFooterEl) cartFooterEl.hidden = true;
  checkoutForm.hidden = false;
  const backBtn = document.querySelector('#checkout-back');
  if (backBtn) backBtn.hidden = false;
  checkoutForm.querySelector('input[name="first_name"]')?.focus();
}

function openCartDrawer() {
  if (!cartDrawer || !cartBackdrop) return;
  updateCartUI();
  showCartView();
  cartDrawer.hidden = false;
  cartBackdrop.hidden = false;
  cartToggle?.setAttribute('aria-expanded', 'true');
  cartClose?.focus();
}

function closeCartDrawer() {
  if (!cartDrawer || !cartBackdrop) return;
  cartDrawer.hidden = true;
  cartBackdrop.hidden = true;
  cartToggle?.setAttribute('aria-expanded', 'false');
}

function updateCartUI() {
  const items = readCart();
  const totalQty = items.reduce((sum, item) => sum + Number(item.qty || 0), 0);
  const subtotal = items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.qty || 0), 0);
  if (cartCount) {
    cartCount.textContent = String(totalQty);
    cartCount.hidden = totalQty === 0;
  }
  if (!cartItemsEl || !cartEmptyEl || !cartFooterEl || !cartSubtotalEl) return;
  cartEmptyEl.hidden = items.length > 0;
  if (cartViewEl && !cartViewEl.hidden) cartFooterEl.hidden = items.length === 0;
  cartSubtotalEl.textContent = formatPrice(subtotal);
  cartItemsEl.innerHTML = items.map(item => `
    <div class="cart-item" data-id="${escapeHTML(item.id)}">
      <img src="${escapeHTML(item.image)}" alt="${escapeHTML(english ? item.nameEn : item.name)}" width="68" height="68" loading="lazy">
      <div class="cart-item-info">
        <h3>${escapeHTML(english ? item.nameEn : item.name)}</h3>
        <div class="cart-item-meta">${formatPrice(item.price)}</div>
        <div class="cart-item-controls">
          <div class="qty-control">
            <button type="button" data-qty-delta="-1" aria-label="${text('تقليل الكمية', 'Decrease quantity')}">-</button>
            <span>${item.qty}</span>
            <button type="button" data-qty-delta="1" aria-label="${text('زيادة الكمية', 'Increase quantity')}">+</button>
          </div>
          <button type="button" class="cart-remove" data-remove="true">${text('حذف', 'Remove')}</button>
        </div>
      </div>
    </div>`).join('');
}

if (cartToggle) {
  cartToggle.addEventListener('click', () => {
    cartDrawer.hidden ? openCartDrawer() : closeCartDrawer();
  });
  cartClose?.addEventListener('click', closeCartDrawer);
  cartBackdrop?.addEventListener('click', closeCartDrawer);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && cartDrawer && !cartDrawer.hidden) closeCartDrawer();
  });
  document.querySelector('#cart-clear')?.addEventListener('click', () => writeCart([]));
  document.querySelector('#cart-proceed')?.addEventListener('click', showCheckoutView);
  document.querySelector('#checkout-back')?.addEventListener('click', showCartView);

  cartItemsEl?.addEventListener('click', event => {
    const row = event.target.closest('.cart-item');
    if (!row) return;
    const id = row.dataset.id;
    const items = readCart();
    const index = items.findIndex(item => item.id === id);
    if (index === -1) return;
    const deltaBtn = event.target.closest('button[data-qty-delta]');
    if (deltaBtn) {
      const nextQty = items[index].qty + Number(deltaBtn.dataset.qtyDelta);
      if (nextQty <= 0) items.splice(index, 1);
      else items[index].qty = Math.min(99, nextQty);
      writeCart(items);
      return;
    }
    if (event.target.closest('button[data-remove]')) {
      items.splice(index, 1);
      writeCart(items);
    }
  });

  document.addEventListener('click', event => {
    const btn = event.target.closest('.add-to-cart-btn[data-product-id]');
    if (!btn) return;
    const product = products.find(p => p.id === btn.dataset.productId);
    if (product) addToCart(product, 1);
  });

  checkoutForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const items = readCart();
    if (items.length === 0) return;

    const formData = new FormData(checkoutForm);
    const agree = formData.get('agree');
    const first_name = String(formData.get('first_name') || '').trim();
    const last_name = String(formData.get('last_name') || '').trim();
    const email = String(formData.get('email') || '').trim();
    const phone = String(formData.get('phone') || '').trim();
    const city = String(formData.get('city') || '').trim();
    const address = String(formData.get('address') || '').trim();
    const notes = String(formData.get('notes') || '').trim();

    if (!first_name || !last_name || !email || !phone || !city || !address) {
      checkoutError.textContent = text('يُرجى ملء جميع الحقول المطلوبة.', 'Please fill in all required fields.');
      checkoutError.hidden = false;
      return;
    }
    if (!agree) {
      checkoutError.textContent = text('يُرجى الموافقة على الشروط والأحكام وسياسة الاسترجاع.', 'Please agree to the Terms & Refund Policy.');
      checkoutError.hidden = false;
      return;
    }

    checkoutError.hidden = true;
    const originalLabel = checkoutSubmit.textContent;
    checkoutSubmit.disabled = true;
    checkoutSubmit.textContent = text('جارٍ التحويل لبوابة الدفع…', 'Redirecting to Paymob…');

    try {
      const response = await fetch('/api/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang: english ? 'en' : 'ar',
          items: items.map(item => ({ id: item.id, qty: item.qty })),
          customer: { first_name, last_name, email, phone, city, address, notes }
        })
      });
      const data = await response.json();
      if (!response.ok || !data?.checkout_url) {
        throw new Error(data?.error || text('تعذّر بدء عملية الدفع.', 'Could not start payment.'));
      }
      location.href = data.checkout_url;
    } catch (error) {
      checkoutError.textContent = error.message || text('حدث خطأ أثناء الاتصال بالخادم.', 'Connection error.');
      checkoutError.hidden = false;
      checkoutSubmit.disabled = false;
      checkoutSubmit.textContent = originalLabel;
    }
  });

  updateCartUI();
}

// ===== Catalog listing =====
if (document.querySelector('#catalog-results')) {
  const categoryId = params.get('category');
  if (categoryId) {
    document.querySelector('#category-overview').hidden = true;
    document.querySelector('.catalog-all').hidden = true;
    document.querySelector('#catalog-results').hidden = false;
    const categoryFilter = document.querySelector('#category-filter');
    const search = document.querySelector('#product-search');
    const grid = document.querySelector('#product-grid');
    const pagination = document.querySelector('#pagination');
    categoryFilter.value = categoryId === 'mpt' || categories.some(c => c[0] === categoryId) ? categoryId : 'all';
    search.value = params.get('q') || '';
    let currentPage = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);
    const pageSize = 24;
    const isMptItem = p => p.brand === 'MPT' || /mpt|ام بي تي|ام ب تي|إم بي تي/i.test(`${p.name} ${p.nameEn}`);

    function renderCatalog() {
      const isMpt = categoryFilter.value === 'mpt';
      const category = isMpt ? null : categories.find(c => c[0] === categoryFilter.value);
      const query = search.value.trim().toLocaleLowerCase();
      const filtered = products.filter(p => (isMpt ? isMptItem(p) : (!category || p.category === category[0])) && `${p.name} ${p.nameEn} ${p.code}`.toLocaleLowerCase().includes(query));
      const pageCount = Math.ceil(filtered.length / pageSize);
      currentPage = Math.min(currentPage, Math.max(1, pageCount));
      const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
      document.querySelector('#category-title').textContent = isMpt ? text('منتجات MPT من Splash Egypt', 'MPT Products by Splash Egypt') : categoryName(category);
      document.querySelector('#result-count').textContent = text(`${filtered.length} منتج`, `${filtered.length} products`);
      document.querySelector('#empty-results').hidden = filtered.length !== 0;
      grid.innerHTML = visible.map(p => {
        const cat = categories.find(c => c[0] === p.category);
        const hasPrice = Number(p.price) > 0;
        const priceHtml = hasPrice ? `<p class="product-price">${escapeHTML(formatPrice(p.price))}</p>` : '';
        const cartIconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>`;
        const footerHtml = hasPrice ? `<div class="product-card-footer">${priceHtml}<button type="button" class="cart-icon-btn add-to-cart-btn" data-product-id="${escapeHTML(p.id)}" aria-label="${text('أضف إلى السلة', 'Add to cart')}" title="${text('أضف إلى السلة', 'Add to cart')}">${cartIconSvg}</button></div>` : '';
        return `<div class="product-card-wrap"><a class="product-card" href="${pageFile('product')}?product=${p.id}"><div class="product-image"><img src="${escapeHTML(p.image)}" alt="${escapeHTML(productName(p))}" width="400" height="400" loading="lazy"></div><div class="card-copy"><bdi class="product-code">${escapeHTML(p.code)}</bdi><h3>${escapeHTML(productName(p))}</h3><p>${escapeHTML(cat[english ? 4 : 3])}</p></div></a>${footerHtml}</div>`;
      }).join('');
      const pageNumbers = [...new Set([1, currentPage - 1, currentPage, currentPage + 1, pageCount])].filter(n => n > 0 && n <= pageCount).sort((a,b) => a-b);
      pagination.innerHTML = pageCount > 1 ? pageNumbers.map((n,index) => {
        const gap = index && n - pageNumbers[index - 1] > 1
          ? `<span class="pagination-gap" role="img" aria-label="${text('صفحات أخرى', 'More pages')}">…</span>` : '';
        return gap + `<button type="button" data-page="${n}" ${n === currentPage ? 'aria-current="page"' : ''} aria-label="${text('الصفحة', 'Page')} ${n}">${n}</button>`;
      }).join('') : '';
      const url = new URL(location.href);
      url.searchParams.set('category', categoryFilter.value);
      query ? url.searchParams.set('q', search.value) : url.searchParams.delete('q');
      currentPage > 1 ? url.searchParams.set('page', currentPage) : url.searchParams.delete('page');
      try { history.replaceState(null, '', url); } catch { /* file:// can restrict History API. */ }
    }
    categoryFilter.addEventListener('change', () => { currentPage = 1; renderCatalog(); });
    search.addEventListener('input', () => { currentPage = 1; renderCatalog(); });
    pagination.addEventListener('click', event => {
      const button = event.target.closest('button[data-page]');
      if (!button) return;
      currentPage = Number(button.dataset.page);
      renderCatalog();
      document.querySelector('#category-title').scrollIntoView({block:'start'});
      const activeButton = pagination.querySelector('[aria-current]');
      activeButton?.focus({preventScroll:true});
    });
    renderCatalog();
  }
}

// ===== Product detail =====
if (document.querySelector('#product-detail')) {
  const detail = document.querySelector('#product-detail');
  const product = products.find(p => p.id === params.get('product'));
  if (!product) {
    detail.innerHTML = `<h1>${text('المنتج غير موجود','Product not found')}</h1><p>${text('اختر منتجًا من الكتالوج لعرض تفاصيله.','Choose a product from the catalog to see its details.')}</p><a class="button primary" href="${pageFile('products')}">${text('تصفح المنتجات','Browse products')}</a>`;
  } else {
    const category = categories.find(c => c[0] === product.category);
    const name = productName(product);
    const description = category[english ? 4 : 3];
    const message = text(`مرحباً Axis Blue، أود معرفة تفاصيل ${product.name} (الكود: ${product.code}).`,`Hello Axis Blue, I would like details about ${product.nameEn} (code: ${product.code}).`);
    const whatsapp = 'https://wa.me/201034031505?text=' + encodeURIComponent(message);
    const hasPrice = Number(product.price) > 0;
    const buyBox = hasPrice ? `<div class="detail-price-row"><span class="detail-price">${escapeHTML(formatPrice(product.price))}</span><button type="button" class="button primary add-to-cart-btn" data-product-id="${escapeHTML(product.id)}">${text('أضف إلى السلة', 'Add to cart')}</button></div>` : '';
    const shieldBadge = `<div class="paymob-trust-badge"><svg class="paymob-shield" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2.2 4.5 5.4v5.7c0 4.9 3.2 9.4 7.5 10.7 4.3-1.3 7.5-5.8 7.5-10.7V5.4L12 2.2Z"/><path d="m8.7 12.1 2.2 2.2 4.5-4.6" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${text('دفع آمن مع Paymob', 'Secure payment with Paymob')}</span></div>`;
    detail.innerHTML = `<p class="breadcrumb detail-breadcrumb"><a href="${pageFile('products')}">${text('المنتجات','Products')}</a> / <a href="${pageFile('products')}?category=${product.category}">${escapeHTML(categoryName(category))}</a></p><div class="detail-layout"><figure class="detail-image"><img src="${escapeHTML(product.image)}" alt="${escapeHTML(name)}" width="400" height="400"></figure><div class="detail-copy">${shieldBadge}<p class="intro-label">${escapeHTML(categoryName(category))}</p><h1>${escapeHTML(name)}</h1><p>${escapeHTML(description)}</p>${buyBox}<dl><div><dt>${text('كود المنتج','Product code')}</dt><dd><bdi>${escapeHTML(product.code || '—')}</bdi></dd></div><div><dt>${text('الفئة','Category')}</dt><dd>${escapeHTML(categoryName(category))}</dd></div></dl><p>${text('المواصفات المذكورة في اسم المنتج تخص هذا الموديل. تواصل معنا لمراجعة ملاءمته لاحتياجات حمام السباحة وتأكيد التفاصيل.','Specifications stated in the product name refer to this model. Contact us to review its suitability for your pool and confirm the details.')}</p><p class="catalog-note">${text('عرض المنتج لا يؤكد توافره لدى المحل. يُرجى التواصل قبل الاتفاق.','This listing does not confirm availability at the shop. Please contact us before making arrangements.')}</p></div></div>`;
    const specificationRows = (product.specs || []).map(spec => `<div><dt>${escapeHTML(english ? spec.labelEn : spec.label)}</dt><dd>${escapeHTML(english ? spec.valueEn : spec.value)}</dd></div>`).join('');
    detail.querySelector('dl').insertAdjacentHTML('beforeend', specificationRows);
    document.title = 'Axis Blue | ' + name;
    const metadata = [['meta[name="description"]',`${name}. ${description}`],['meta[property="og:title"]',`Axis Blue | ${name}`],['meta[property="og:description"]',description],['meta[name="twitter:title"]',`Axis Blue | ${name}`],['meta[name="twitter:description"]',`${name}. ${description}`]];
    for (const [selector, content] of metadata) document.querySelector(selector).content = content;
    document.querySelector('.contact-band .whatsapp').href = whatsapp;
    const canonical = new URL(pageFile('product'), 'https://axisblue.vercel.app/');
    canonical.searchParams.set('product', product.id);
    document.querySelector('link[rel="canonical"]').href = canonical.href;
    document.querySelector('meta[property="og:url"]').content = canonical.href;
  }
}

// ===== Payment status page =====
const statusCard = document.querySelector('#payment-status-card');
if (statusCard) {
  const success = params.get('success') === 'true';
  const pending = params.get('pending') === 'true';
  const txnId = params.get('id') || '';
  const merchantOrderId = params.get('merchant_order_id') || '';
  const amountCents = Number(params.get('amount_cents') || 0);
  const currency = params.get('currency') || 'EGP';
  const message = params.get('data.message') || '';

  let stateClass = 'is-failed';
  let heading = text('لم تكتمل عملية الدفع', 'Payment was not completed');
  let summary = text('يمكنك المحاولة مرة أخرى أو التواصل معنا للمساعدة في إتمام طلبك.', 'You can try again or contact us for help completing your order.');

  if (success) {
    stateClass = 'is-success';
    heading = text('تم استلام عملية الدفع بنجاح', 'Payment completed successfully');
    summary = text('شكرًا لطلبك من Axis Blue. تم تسجيل العملية، وسيتأكد التحديث النهائي تلقائيًا عبر إشعار Paymob.', 'Thank you for ordering from Axis Blue. Your payment was submitted and final confirmation is verified via Paymob notification.');
    savePreference(CART_KEY, '[]');
    updateCartUI();
  } else if (pending) {
    stateClass = 'is-pending';
    heading = text('عملية الدفع قيد المراجعة', 'Payment is pending');
    summary = text('المعاملة قيد المعالجة حاليًا لدى بوابة الدفع. سيتحدث وضع الطلب تلقائيًا فور التأكيد.', 'Your transaction is currently being processed. Your order status will update automatically once confirmed.');
  }

  const rows = [];
  if (merchantOrderId) rows.push([text('رقم الطلب', 'Order reference'), merchantOrderId]);
  if (txnId) rows.push([text('رقم العملية', 'Transaction ID'), txnId]);
  if (amountCents > 0) rows.push([text('المبلغ', 'Amount'), `${(amountCents / 100).toFixed(2)} ${currency}`]);
  if (message) rows.push([text('رسالة البوابة', 'Gateway message'), message]);

  statusCard.className = `status-card ${stateClass}`;
  statusCard.innerHTML = `<h2>${escapeHTML(heading)}</h2><p>${escapeHTML(summary)}</p>${
    rows.length ? `<dl>${rows.map(([label, val]) => `<div><dt>${escapeHTML(label)}</dt><dd><bdi>${escapeHTML(val)}</bdi></dd></div>`).join('')}</dl>` : ''
  }<div class="status-actions"><a class="button primary" href="${pageFile('products')}">${text('العودة للمنتجات', 'Back to products')}</a><a class="button outline" href="${pageFile('contact')}">${text('تواصل معنا', 'Contact us')}</a></div>`;
}

// ===== Subtle scroll reveal & back-to-top (GPU-only, respects reduced motion) =====
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reduceMotion && 'IntersectionObserver' in window) {
  const revealTargets = document.querySelectorAll('.service-grid article, .home-products .category-card, .about-layout, .service-detail, .policy-section, .contact-band');
  const observer = new IntersectionObserver((entries, obs) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-revealed');
        obs.unobserve(entry.target);
      }
    }
  }, { rootMargin: '0px 0px -40px 0px', threshold: 0.08 });
  revealTargets.forEach(el => {
    const rect = el.getBoundingClientRect();
    if (rect.top > window.innerHeight * 0.92) {
      el.classList.add('reveal');
      observer.observe(el);
    }
  });
}

const backToTop = document.createElement('button');
backToTop.type = 'button';
backToTop.className = 'back-to-top';
backToTop.setAttribute('aria-label', text('العودة إلى الأعلى', 'Back to top'));
backToTop.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>';
document.body.appendChild(backToTop);

let scrollTicking = false;
const toggleBackToTop = () => {
  backToTop.classList.toggle('is-visible', window.scrollY > 420);
  scrollTicking = false;
};
window.addEventListener('scroll', () => {
  if (!scrollTicking) {
    scrollTicking = true;
    requestAnimationFrame(toggleBackToTop);
  }
}, { passive: true });
backToTop.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
});
toggleBackToTop();

// Restore scroll position after switching language
try {
  const savedY = sessionStorage.getItem('axis-scroll-y');
  if (savedY !== null) {
    sessionStorage.removeItem('axis-scroll-y');
    const y = Number.parseInt(savedY, 10);
    if (Number.isFinite(y) && y > 0) {
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      const jump = () => window.scrollTo({ top: y, left: 0, behavior: 'instant' });
      requestAnimationFrame(jump);
      window.addEventListener('load', () => { jump(); setTimeout(jump, 150); }, { once: true });
      setTimeout(jump, 220);
    }
  }
} catch {}

// Homepage header nav scroll-spy underline
if (document.querySelector('#home')) {
  const navLinks = [...document.querySelectorAll('#navigation > a[href]')];
  const findNav = key => navLinks.find(a => (a.getAttribute('href') || '').toLowerCase().includes(key));
  const sectionMap = [
    ['#home', findNav('index')],
    ['#services', findNav('services')],
    ['#mpt', findNav('products')],
    ['#products', findNav('products')],
    ['#about', findNav('about')],
    ['.contact-band', findNav('contact')],
  ].map(([sel, link]) => [document.querySelector(sel), link]).filter(([el, link]) => el && link);
  if (sectionMap.length) {
    const setActiveNav = activeLink => {
      navLinks.forEach(a => a.removeAttribute('aria-current'));
      if (activeLink) activeLink.setAttribute('aria-current', 'page');
    };
    let spyTicking = false;
    const updateSpy = () => {
      const marker = window.scrollY + Math.min(260, window.innerHeight * 0.35);
      const nearBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 80;
      let active = nearBottom ? sectionMap[sectionMap.length - 1][1] : sectionMap[0][1];
      if (!nearBottom) {
        for (const [el, link] of sectionMap) {
          const top = el.getBoundingClientRect().top + window.scrollY;
          if (top <= marker) active = link;
        }
      }
      setActiveNav(active);
      spyTicking = false;
    };
    window.addEventListener('scroll', () => {
      if (!spyTicking) {
        spyTicking = true;
        requestAnimationFrame(updateSpy);
      }
    }, { passive: true });
    window.addEventListener('resize', updateSpy, { passive: true });
    updateSpy();
  }
}
