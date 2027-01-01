// Optional maintenance command: node build-pages.cjs. No build needed for visitors.
const fs = require('node:fs');
const arabicCopy = value => String(value).replace(/مسبحك/g,'حمام السباحة').replace(/للمسبح/g,'لحمام السباحة').replace(/بالمسبح/g,'بحمام السباحة').replace(/المسبح/g,'حمام السباحة').replace(/مسبح/g,'حمام السباحة');
const categories = require('./site-content.cjs').map(c => c.map(v => typeof v === 'string' ? arabicCopy(v) : v));
const siteUrl = 'https://axisblue.vercel.app/';
const catalog = JSON.parse(fs.readFileSync('catalog.json', 'utf8'));
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const facebook = 'https://web.facebook.com/profile.php?id=61584932767330';
// Preserve the approved shared icon sprite and utility symbols.
const sprite = fs.readFileSync('assets/icons/sprite.svg','utf8').trim();
const utilityIcons = {
 "sun": "<svg class=\"icon-sun\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2\"/></svg>",
 "moon": "<svg class=\"icon-moon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M21 13A9 9 0 0 1 11 3 9 9 0 1 0 21 13Z\"/></svg>",
 "menu": "<svg class=\"icon-menu\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 6h16M4 12h16M4 18h16\"/></svg>",
 "cart": "<svg class=\"icon-cart\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"9\" cy=\"20\" r=\"1.5\"/><circle cx=\"18\" cy=\"20\" r=\"1.5\"/><path d=\"M2.5 3.5h3l2.2 10.5a2 2 0 0 0 2 1.5h7.8a2 2 0 0 0 1.9-1.4L21.5 7H6.2\"/></svg>",
 "close": "<svg class=\"icon-close\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 6l12 12M18 6 6 18\"/></svg>"
};
const icon = name => utilityIcons[name] || `<svg class="ico ${['setup','install','support'].includes(name)?'service-icon':'contact-icon'} icon-${name}" aria-hidden="true" focusable="false"><use href="#ax-${name==='location'?'pin':name}"/></svg>`;
const pageContactIcon = icon;


for (const lang of ['ar','en']) {
 const en = lang === 'en';
 const t = (ar,eng) => en ? eng : ar;
 const file = name => (en ? 'en-' : '') + name + '.html';
 const wa = msg => 'https://wa.me/201034031505?text=' + encodeURIComponent(msg);
 const hello = t('مرحباً AXIS Blue، أود الاستفسار عن ', 'Hello AXIS Blue, I would like to ask about ');
 const waButton = (label,subject,cls='primary',showIcon=true) => `<a class="button whatsapp ${cls}" href="${wa(hello+subject)}" target="_blank" rel="noopener noreferrer">${showIcon ? icon('whatsapp') : ''}${label}</a>`;
 const address = t('التجمع الأول، كايرو فيرست مول، منطقة خدمات التجمع الأول، خلف معهد الأورام، القاهرة، مصر.','First Settlement, Cairo First Mall, First Settlement Services Area, behind the Oncology Institute, Cairo, Egypt.');
 const facebookLink = `<a class="social-link facebook" href="${facebook}" target="_blank" rel="noopener noreferrer">${icon('facebook')}<span>${t('تابعنا على فيسبوك','Follow us on Facebook')}</span></a>`;
 const footerAddress = t('التجمع الأول، كايرو فيرست مول<br>منطقة خدمات التجمع الأول، خلف معهد الأورام<br>القاهرة، مصر','First Settlement, Cairo First Mall<br>First Settlement Services Area, behind the Oncology Institute<br>Cairo, Egypt');
 const contactLinks = `<div class="contact-links"><a href="tel:+201034031505">${icon('phone',true)}<bdi>01034031505</bdi></a><a class="whatsapp" href="${wa(hello+t('المنتجات والخدمات.','products and services.'))}" target="_blank" rel="noopener noreferrer">${icon('whatsapp',true)}<span>${t('واتساب','WhatsApp')}</span></a></div>`;
 const nav = [['index',t('الرئيسية','Home')],['services',t('الخدمات','Services')],['products',t('المنتجات','Products')],['about',t('من نحن','About')],['contact',t('تواصل معنا','Contact')]];
 const policyNav = [
  ['refund-policy',t('سياسة الاستبدال والاسترجاع','Refund & Return Policy')],
  ['shipping-policy',t('سياسة الشحن والتوصيل','Shipping & Delivery Policy')],
  ['privacy-policy',t('سياسة الخصوصية','Privacy Policy')],
  ['terms',t('الشروط والأحكام','Terms & Conditions')]
 ];
 const categoryCard = c => {
   const product = catalog.find(p=>p.category===c[0]);
   return `<a class="category-card" href="${file('products')}?category=${c[0]}"><div class="category-image"><img src="${escape(product.image)}" alt="${escape(t(c[1],c[2]))}" width="400" height="400" loading="lazy"></div><div class="card-copy"><h3>${t(c[1],c[2])}</h3><p>${t(c[3],c[4])}</p></div></a>`;
 };
 const serviceItems = [
  ['setup',t('التجهيز','Equipment selection'),t('نساعدك تختار المعدات والمستلزمات المناسبة لحمام السباحة حسب احتياجك.','We help you choose pool equipment and supplies to suit your needs.'),t('بنبدأ بفهم احتياج حمام السباحة والمعدات الموجودة فيه، وبعدها نساعدك تختار المستلزمات المناسبة للتجهيز أو استبدال قطعة. تقدر تستفسر عن الطلمبات والفلاتر والإضاءة وأدوات التنظيف وغيرها من المعدات، ونعرفك بوظيفة كل نوع والمواصفات المهمة قبل ما تختار.','We start by understanding your pool requirements and existing equipment, then help you select suitable supplies for setup or replacement. Ask us about pumps, filters, lighting, cleaning tools and other equipment. We explain what each type does and the specifications that matter before you choose.')],
  ['install',t('التركيب','Installation'),t('نركّب معدات حمام السباحة ونجهّزها للتشغيل بما يناسب احتياجك.','We install pool equipment and prepare it for operation to suit your needs.'),t('نراجع معاك نوع المعدات ومتطلبات تركيبها، وننسق خطوات التركيب والتوصيل بما يناسب احتياج حمام السباحة. قبل التنفيذ، نوضح لك تفاصيل الخدمة ونجهّز المعدات للاستخدام.','We review the equipment and its installation requirements with you, then coordinate installation and connections to suit your pool. Before work begins, we explain the service details and prepare the equipment for use.')],
  ['support',t('الصيانة والدعم','Maintenance & support'),t('متابعة وصيانة معدات حمام السباحة، مع دعم يوجّهك في كل خطوة.','Pool equipment care and maintenance, with guidance at every step.'),t('دعمنا مستمر معاك في كل خطوة. نتابع معاك معدات حمام السباحة بعد تركيبها، ونوضح لك طريقة تشغيلها والعناية بها، ونرد على استفساراتك ونساعدك في متابعة الصيانة المطلوبة. من اختيار المعدات لحد ما تطمّن إن كل حاجة شغالة بالشكل المناسب، تقدر ترجع لنا وتلاقي دعم يوجّهك.','Our support continues at every step. After installation, we follow up on your pool equipment, explain how to operate and care for it, answer your questions and help you understand the maintenance it needs. From choosing equipment to checking that everything is working as it should, you can come back to us for guidance.')]
 ];
 const moreArrow = '<svg class="link-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 12H5m6-6-6 6 6 6"/></svg>';
 const services = `<div class="service-grid">${serviceItems.map(([i,title,desc])=>`<article><span class="service-symbol">${icon(i)}</span><h3>${title}</h3><p>${desc}</p></article>`).join('')}</div>`;
 const serviceDetails = `<section class="container section service-details">${serviceItems.map(([i,title,,detail])=>`<article class="service-detail" id="${i}"><span class="service-symbol">${icon(i)}</span><div><h2>${title}</h2><p>${detail}</p></div></article>`).join('')}</section>`;
 const aboutTitle = t('AXIS Blue… عناية بكل تفاصيل حمام السباحة','AXIS Blue… care for every pool detail');
 const aboutBody = t('في التجمع الأول، نوفر مستلزمات ومعدات حمامات السباحة، ونساعدك تختار الأنسب لاحتياجك. ومن التجهيز والتركيب للصيانة والدعم، نكون معاك بخطوات واضحة وتواصل مباشر، عشان تلاقي احتياجات حمام السباحة في مكان واحد.','In First Settlement, we supply pool equipment and help you choose what suits your needs. From equipment selection and installation to maintenance and support, we offer clear steps and direct communication, bringing your pool requirements together in one place.');
 const heroImage = `<picture><source media="(min-width:1001px)" srcset="assets/pool-hero-desktop-1100.jpg 1100w, assets/pool-hero-desktop-1600.jpg 1600w" sizes="100vw"><img src="assets/pool-hero-v3-1600.jpg" srcset="assets/pool-hero-v3-800.jpg 800w, assets/pool-hero-v3-1600.jpg 1600w" sizes="100vw" alt="${t('حمام سباحة حديث بمياه زرقاء صافية في ضوء النهار','A modern swimming pool with clear blue water in daylight')}" width="1600" height="650" fetchpriority="high"></picture>`;
 const poolImage = `<img src="assets/team-maintenance-1400.jpg" srcset="assets/team-maintenance-800.jpg 800w, assets/team-maintenance-1400.jpg 1400w" sizes="(max-width: 800px) 100vw, 50vw" alt="${t('مشهد توضيحي لفنيين يفحصان المياه وينظفان حمام سباحة','Illustrative scene of technicians testing pool water and cleaning a pool')}" width="1400" height="1050" loading="lazy">`;
 const homeAboutImage = `<img src="assets/team-installation-1400.jpg" srcset="assets/team-installation-800.jpg 800w, assets/team-installation-1400.jpg 1400w" sizes="(max-width: 800px) 100vw, 50vw" alt="${t('مشهد توضيحي لفنيين يركبان سلم حمام سباحة','Illustrative scene of technicians installing a pool ladder')}" width="1400" height="1050" loading="lazy">`;
 const intro = (title,desc) => `<section class="page-intro container"><p class="breadcrumb"><a href="${file('index')}">${t('الرئيسية','Home')}</a> / ${title}</p><h1>${title}</h1><p>${desc}</p></section>`;
 const cta = (showIcon=false) => `<section id="contact" class="contact-band container"><div><h2>${t('تجهيز أو تركيب أو صيانة؟ إحنا معاك','Equipment, installation or maintenance? We’re here for you.')}</h2><p>${t('كل حاجة تبدأ بخطوة.','Everything starts with a step.')}</p></div>${waButton(t('تواصل عبر واتساب','Chat on WhatsApp'),t('تجهيز وتركيب وصيانة معدات حمامات السباحة.','pool equipment, installation and maintenance.'),'light',showIcon)}</section>`;
 const notice = t('المنتجات معروضة للتعريف والاستفسار أو الشراء المباشر للمنتجات الموضّح سعرها. يُرجى التواصل لتأكيد التوافر قبل التركيب.','Products are shown for reference, inquiry, or direct purchase where a price is listed. Contact us to confirm availability before installation.');
 const policyLayout = (title, desc, sections) => `${intro(title, desc)}<section class="container section policy-content">${sections.map(([heading, body]) => `<article class="policy-section"><h2>${heading}</h2>${body}</article>`).join('')}</section>${cta()}`;
 const pages = {
  index:{title:t('مستلزمات وتركيب وصيانة حمامات السباحة','Pool supplies, installation and maintenance'),desc:t('AXIS Blue لمستلزمات ومعدات حمامات السباحة في التجمع الأول: تجهيز، تركيب، صيانة ودعم لمساعدتك في اختيار المعدات والعناية بها.','AXIS Blue pool supplies and equipment in First Settlement, Cairo: equipment selection, installation, maintenance and support.'),content:`<section id="home" class="hero" aria-labelledby="hero-title"><figure class="hero-image">${heroImage}</figure><span class="water-reflection" aria-hidden="true"></span><div class="container hero-content"><div class="hero-copy"><span class="hero-eyebrow">${t('التجمع الأول · مستلزمات وخدمات حمامات السباحة','First Settlement · Pool Equipment & Care')}</span><h1 id="hero-title">${t('خلي حمام السباحة جاهز للحظة اللي تحبها','Get your pool ready for the moment you love')}</h1><p>${t('من اختيار المعدات المناسبة لحد التركيب والصيانة، كل احتياجات حمام السباحة في مكان واحد بالتجمع الأول.','From choosing the right equipment to installation and maintenance, find everything your pool needs in one place in First Settlement.')}</p><div class="actions"><a class="button primary hero-cta-primary" href="${file('products')}">${t('استكشف المنتجات','Explore products')}</a>${waButton(t('استشارة عبر واتساب','Ask on WhatsApp'),t('اختيار معدات وخدمات حمامات السباحة.','choosing pool equipment and services.'),'hero-cta-wa',true)}</div></div></div></section><section id="services" class="service-section container section"><div class="section-heading"><h2>${t('الخدمات','Services')}</h2><a class="text-link section-more" href="${file('services')}"><span>${t('اعرف أكتر عن الخدمات','Explore services')}</span>${moreArrow}</a></div>${services}</section><section id="products" class="section container"><div class="section-heading"><div><h2>${t('المنتجات','Products')}</h2></div><a class="text-link section-more" href="${file('products')}"><span>${t('عرض كل المنتجات','View all products')}</span>${moreArrow}</a></div><div class="category-grid home-products">${[categories[0],categories[1],categories[3],categories[6]].map(categoryCard).join('')}</div></section><section id="about" class="container about-layout section home-about"><div><p class="intro-label">${t('من نحن','About us')}</p><h2>${aboutTitle}</h2><p>${aboutBody}</p><a class="text-link" href="${file('about')}">${t('اعرف أكتر عن AXIS Blue','More about AXIS Blue')}</a></div><figure class="about-image">${homeAboutImage}</figure></section>${cta()}`},
  products:{title:t('المنتجات','Products'),desc:t('استكشف معدات ومستلزمات حمامات السباحة حسب الفئة، وتعرف على تفاصيل المنتجات.','Explore pool equipment and supplies by category and view product details.'),content:`${intro(t('المنتجات','Products'),t('كل ما يحتاجه حمام السباحة، من أنظمة الفلترة إلى أدق التفاصيل.','From water circulation to the finishing details. Explore supplies for your pool.'))}<section class="container catalog"><p class="catalog-note">${notice}</p><div id="category-overview"><div class="category-grid">${categories.map(categoryCard).join('')}</div></div><section id="catalog-results" hidden aria-label="${t('قائمة المنتجات','Product list')}"><a class="text-link" href="${file('products')}">${t('كل الفئات','All categories')}</a><div class="catalog-heading"><h2 id="category-title"></h2><p id="result-count" role="status" aria-live="polite"></p></div><div class="catalog-tools"><label>${t('الفئة','Category')}<select id="category-filter"><option value="all">${t('جميع المنتجات','All products')}</option>${categories.map(c=>`<option value="${c[0]}">${t(c[1],c[2])}</option>`).join('')}</select></label><label>${t('ابحث باسم المنتج أو الكود','Search by product name or code')}<input id="product-search" type="search" autocomplete="off" placeholder="${t('مثال: طلمبة أو SVQ100','Example: pump or SVQ100')}"></label></div><div class="product-grid" id="product-grid"></div><p id="empty-results" hidden>${t('لا توجد نتائج مطابقة. جرّب اسمًا أو كودًا آخر.','No matching products. Try a different name or code.')}</p><nav class="pagination" id="pagination" aria-label="${t('صفحات المنتجات','Product pages')}"></nav></section><div class="catalog-all"><a class="button outline" href="${file('products')}?category=all">${t('عرض كل المنتجات','View all products')}</a></div><noscript><p>${t('لتصفح تفاصيل المنتجات، يرجى تفعيل JavaScript أو التواصل معنا مباشرة.','Enable JavaScript to browse product details, or contact us directly.')}</p></noscript></section>${cta()}`,catalog:true},
  services:{title:t('الخدمات','Services'),desc:t('خدمات AXIS Blue في التجمع الأول: تجهيز حمامات السباحة واختيار المعدات، والتركيب، والصيانة والدعم بخطوات واضحة.','AXIS Blue services in First Settlement: equipment selection, pool equipment installation, maintenance and support.'),content:`${intro(t('الخدمات','Services'),t('من التجهيز والتركيب للصيانة والدعم، نساعدك في كل خطوة.','From equipment selection and installation to maintenance and support, we guide you through each step.'))}${serviceDetails}${cta()}`},
  about:{title:t('من نحن','About us'),desc:t('تعرف على AXIS Blue لمستلزمات ومعدات حمامات السباحة في التجمع الأول، وخدمات التجهيز والتركيب والصيانة والدعم.','Meet AXIS Blue in First Settlement: pool equipment and supplies, equipment selection, installation, maintenance and support.'),content:`${intro(t('من نحن','About us'),t('تعرف على AXIS Blue.','Get to know AXIS Blue.'))}<section class="container about-layout section"><div><h2>${aboutTitle}</h2><p>${aboutBody}</p></div><figure class="about-image">${poolImage}</figure></section>${cta()}`},
  contact:{title:t('تواصل معنا','Contact us'),desc:t('اتصل بـ AXIS Blue على 01034031505 أو عبر واتساب وفيسبوك. كايرو فيرست مول، منطقة خدمات التجمع الأول، القاهرة.','Contact AXIS Blue by phone on 01034031505, WhatsApp or Facebook. Cairo First Mall, First Settlement, Cairo.'),content:`${intro(t('تواصل معنا','Contact us'),t('سؤالك عن حمام السباحة يبدأ بمحادثة. اختر الطريقة الأنسب لك.','Your pool questions start with a conversation. Choose the way that suits you.'))}<section class="container contact-layout section"><div class="contact-details"><article><div class="contact-action phone">${pageContactIcon('phone')}<div><h2>${t('اتصل بنا','Call us')}</h2><a class="contact-target phone-link" href="tel:+201034031505"><bdi class="phone-number">01034031505</bdi></a></div></div></article><article><div class="contact-action whatsapp">${pageContactIcon('whatsapp')}<div><h2>${t('واتساب','WhatsApp')}</h2><p>${t('أرسل استفسارك عن المنتجات أو الخدمات مباشرة إلى المحل.','Send your product or service questions directly to the shop.')}</p><a class="contact-target contact-prompt whatsapp-link" href="${wa(hello+t('المنتجات والخدمات.','products and services.'))}" target="_blank" rel="noopener noreferrer">${t('ابدأ المحادثة','Start a conversation')}</a></div></div></article><article class="facebook-contact">${facebookLink.replace(icon('facebook'),pageContactIcon('facebook'))}</article></div><article class="address-card"><span class="intro-label">${t('يسعدنا تواصلك','Let’s connect')}</span><h2 class="address-title">${pageContactIcon('location')}<span>AXIS Blue<br>${t('التجمع الأول، القاهرة','First Settlement, Cairo')}</span></h2><p>${address}</p><p class="small">${t('للاستفسار عن تفاصيل الوصول، تواصل معنا قبل الزيارة.','Contact us before visiting if you need directions.')}</p></article></section>`},
  product:{title:t('تفاصيل المنتج','Product details'),desc:t('تفاصيل ومواصفات معدات حمامات السباحة. تواصل مع AXIS Blue لمعرفة المزيد.','Pool equipment product details. Get in touch with AXIS Blue to learn more.'),content:`<section id="product-detail" class="container section"><h1>${t('تفاصيل المنتج','Product details')}</h1><p>${t('جارٍ عرض التفاصيل…','Loading details…')}</p><noscript>${t('يرجى تفعيل JavaScript لعرض المنتج أو الاتصال على 01034031505.','Enable JavaScript to view this product or call 01034031505.')}</noscript></section>${cta(true)}`,catalog:true},
  'refund-policy':{
   title:t('سياسة الاستبدال والاسترجاع','Refund & Return Policy'),
   desc:t('شروط وإجراءات الاستبدال والاسترجاع واسترداد المدفوعات لدى AXIS Blue.','Conditions and procedures for returns, exchanges and refunds at AXIS Blue.'),
   content: policyLayout(
    t('سياسة الاستبدال والاسترجاع','Refund & Return Policy'),
    t('نحرص على رضاك التام عن مشترياتك من AXIS Blue. توضح هذه السياسة قواعد الاستبدال والاسترجاع واسترداد المبالغ المدفوعة.','We care about your satisfaction with every purchase from AXIS Blue. This policy explains how returns, exchanges and refunds work.'),
    [
     [t('مدة الاسترجاع والاستبدال','Return & exchange window'), `<p>${t('يمكن طلب استبدال أو استرجاع المنتجات غير المستخدمة خلال 14 يومًا من تاريخ الاستلام، بشرط أن تكون في حالتها الأصلية وعبوتها الكاملة ومعها كافة الملحقات وفاتورة الشراء.','Unused products may be returned or exchanged within 14 days of delivery, provided they are in original condition, unopened packaging, with all accessories and the purchase receipt.')}</p>`],
     [t('المنتجات المستثناة','Non-returnable items'), `<ul><li>${t('الكيماويات ومواد معالجة المياه بعد فتح العبوة.','Pool chemicals and water treatment products once opened.')}</li><li>${t('المعدات التي تم تركيبها أو تشغيلها بالفعل ما لم يظهر بها عيب مصنعي.','Equipment that has already been installed or operated, unless a manufacturing defect is confirmed.')}</li><li>${t('الطلبات الخاصة أو القطع المقطوعة حسب مقاس محدد.','Custom orders or items cut to specific dimensions.')}</li></ul>`],
     [t('طريقة استرداد المبلغ','Refund method'), `<p>${t('يُرد المبلغ بنفس وسيلة الدفع المستخدمة عند الشراء عبر بوابة Paymob خلال 5 إلى 14 يوم عمل من تاريخ استلام المنتج وفحصه والتأكد من مطابقته للشروط.','Refunds are issued to the original payment method used through Paymob within 5 to 14 business days after we receive and inspect the returned item.')}</p>`],
     [t('تقديم طلب استرجاع','How to request a return'), `<p>${t('لبدء طلب استبدال أو استرجاع، تواصل معنا عبر الهاتف أو واتساب على الرقم 01034031505 مع ذكر رقم الطلب وتفاصيل المنتج.','To initiate a return or exchange, contact us by phone or WhatsApp at 01034031505 with your order reference and product details.')}</p>`]
    ]
   )
  },
  'shipping-policy':{
   title:t('سياسة الشحن والتوصيل','Shipping & Delivery Policy'),
   desc:t('تفاصيل ومناطق ومدة الشحن والتوصيل لمستلزمات ومعدات حمامات السباحة من AXIS Blue.','Shipping areas, delivery timelines and handover details for AXIS Blue orders.'),
   content: policyLayout(
    t('سياسة الشحن والتوصيل','Shipping & Delivery Policy'),
    t('توضح هذه السياسة آلية تجهيز الطلبات وتسليمها داخل القاهرة الجديدة وباقي محافظات مصر.','This policy explains how orders are prepared and delivered across New Cairo and other Egyptian governorates.'),
    [
     [t('مناطق التوصيل','Delivery coverage'), `<p>${t('نوفر التوصيل داخل التجمع الأول والقاهرة الجديدة والقاهرة الكبرى، كما نرتب الشحن لباقي محافظات مصر بالتنسيق مع شركات الشحن المعتمدة.','We deliver across First Settlement, New Cairo and Greater Cairo, and arrange shipping to other Egyptian governorates through trusted courier partners.')}</p>`],
     [t('مدة تجهيز الطلب والتوصيل','Processing & delivery time'), `<ul><li>${t('تجهيز الطلبات المؤكدة يتم خلال 1 إلى 2 يوم عمل.','Confirmed orders are prepared within 1 to 2 business days.')}</li><li>${t('التوصيل داخل القاهرة الكبرى يستغرق عادةً من 2 إلى 4 أيام عمل.','Delivery within Greater Cairo typically takes 2 to 4 business days.')}</li><li>${t('الشحن للمحافظات الأخرى يستغرق من 3 إلى 7 أيام عمل حسب المنطقة وطبيعة المعدات.','Shipping to other governorates takes 3 to 7 business days depending on location and equipment size.')}</li></ul>`],
     [t('رسوم الشحن والاستلام من الفرع','Shipping fees & store pickup'), `<p>${t('تُحدَّد تكلفة الشحن حسب وزن وحجم الطلب والمنطقة، ويتم تأكيدها معك قبل الشحن. كما يمكنك الاستلام مباشرة من فرعنا في كايرو فيرست مول بالتجمع الأول بعد تأكيد الطلب.','Shipping fees depend on order weight, size and destination and are confirmed with you prior to dispatch. You may also pick up confirmed orders from our First Settlement store at Cairo First Mall.')}</p>`]
    ]
   )
  },
  'privacy-policy':{
   title:t('سياسة الخصوصية','Privacy Policy'),
   desc:t('كيف تجمع AXIS Blue بياناتك الشخصية وتحميها عند التصفح أو إتمام عمليات الدفع الإلكتروني.','How AXIS Blue collects, uses and protects your personal information during browsing and online checkout.'),
   content: policyLayout(
    t('سياسة الخصوصية','Privacy Policy'),
    t('نحترم خصوصيتك ونلتزم بحماية بياناتك الشخصية وفقًا للقوانين المعمول بها في جمهورية مصر العربية.','We respect your privacy and are committed to protecting your personal data under applicable Egyptian regulations.'),
    [
     [t('البيانات التي نجمعها','Information we collect'), `<p>${t('عند إتمام طلب شراء أو التواصل معنا، قد نجمع الاسم، رقم الهاتف، البريد الإلكتروني، عنوان التوصيل، وتفاصيل الطلب اللازمة لتنفيذ الخدمة.','When placing an order or contacting us, we may collect your name, phone number, email address, delivery address and order details required to fulfill your request.')}</p>`],
     [t('أمان بيانات الدفع','Payment data security'), `<p>${t('تتم جميع عمليات الدفع الإلكتروني عبر بوابة Paymob المعتمدة والمشفرة. لا نقوم بتخزين بيانات البطاقات البنكية أو أرقامها السرية على خوادم موقعنا بأي شكل.','All online payments are processed securely through Paymob. We never store your card numbers, CVV codes or banking credentials on our servers.')}</p>`],
     [t('استخدام البيانات ومشاركتها','How we use & share data'), `<p>${t('نستخدم بياناتك فقط لتأكيد الطلبات، وتنسيق التوصيل، وتقديم الدعم الفني. ولا نبيع بياناتك أو نشاركها إلا مع مزودي الخدمة الضروريين لإتمام الطلب مثل بوابة الدفع وشركات الشحن.','We use your information only to confirm orders, coordinate delivery and provide support. We do not sell your data or share it except with service providers required to fulfill your order, such as the payment gateway and courier.')}</p>`],
     [t('التواصل بشأن الخصوصية','Privacy inquiries'), `<p>${t('لأي طلب يتعلق بمراجعة أو تعديل أو حذف بياناتك، تواصل معنا عبر الرقم 01034031505.','For any request to review, update or delete your personal data, please call or message us on 01034031505.')}</p>`]
    ]
   )
  },
  terms:{
   title:t('الشروط والأحكام','Terms & Conditions'),
   desc:t('الشروط والأحكام المنظمة لاستخدام موقع AXIS Blue وشراء المنتجات عبر الإنترنت.','Terms and conditions governing the use of the AXIS Blue website and online purchases.'),
   content: policyLayout(
    t('الشروط والأحكام','Terms & Conditions'),
    t('باستخدامك لموقع AXIS Blue أو إتمام أي طلب شراء، فإنك توافق على الشروط والأحكام التالية.','By using the AXIS Blue website or placing an order, you agree to the following terms and conditions.'),
    [
     [t('الأسعار والتوافر','Pricing & availability'), `<p>${t('جميع الأسعار المعروضة بالجنيه المصري (EGP) وتُراجع على الخادم عند إنشاء عملية الدفع لضمان الدقة. قد تخضع الكميات للتوافر الفعلي لدى المحل، وفي حال عدم توافر منتج بعد الدفع يتم التواصل معك فورًا للاستبدال أو رد المبلغ كاملًا.','All prices are listed in Egyptian Pounds (EGP) and verified server-side when creating payment. Availability is subject to actual stock; if an item becomes unavailable after payment, we will contact you promptly for an exchange or full refund.')}</p>`],
     [t('تأكيد الطلبات والدفع','Order confirmation & payment'), `<p>${t('لا يُعد الطلب مؤكدًا نهائيًا إلا بعد تأكيد نجاح عملية الدفع عبر بوابة Paymob. يحتفظ الموقع بحق إلغاء أي طلب يتضمن خطأً تقنيًا واضحًا في السعر أو البيانات.','Orders are finalized only after payment is confirmed via Paymob. We reserve the right to cancel orders containing clear technical pricing or data errors.')}</p>`],
     [t('المسؤولية والاستخدام','Use & liability'), `<p>${t('يُرجى التأكد من ملاءمة المعدات والكيماويات لطبيعة حمام السباحة واتباع إرشادات التشغيل والسلامة المرفقة مع كل منتج. فريقنا متاح للاستشارة قبل الشراء أو التركيب.','Please verify that equipment and chemicals suit your pool system and follow the safety and operation instructions included with each product. Our team is available for guidance before purchase or installation.')}</p>`],
     [t('تحديث الشروط','Updates to these terms'), `<p>${t('قد نقوم بتحديث هذه الشروط عند الحاجة، وتسري النسخة المنشورة على هذه الصفحة وقت استخدامك للموقع أو إتمام طلبك.','We may update these terms as needed. The version published on this page applies at the time you use the site or place an order.')}</p>`]
    ]
   )
  },
  'payment-status':{
   title:t('حالة الدفع','Payment Status'),
   desc:t('نتيجة عملية الدفع لطلبك لدى AXIS Blue.','Payment result for your AXIS Blue order.'),
   noindex:true,
   content:`${intro(t('حالة الدفع','Payment Status'),t('متابعة نتيجة عملية الدفع عبر بوابة Paymob.','Tracking the result of your Paymob payment.'))}<section class="container section"><div id="payment-status-card" class="status-card" role="status" aria-live="polite"><h2>${t('جارٍ التحقق من حالة الطلب…','Checking your order status…')}</h2><p>${t('يرجى الانتظار لحظة.','Please wait a moment.')}</p></div></section>`
  }
 };
 for (const [name,p] of Object.entries(pages)) {
  const alternate = (en ? '' : 'en-')+name+'.html';
  const active = name==='product'?'products':name;
  const logo = `<picture><img class="logo-light" src="assets/logo-web.png" alt="${t('شعار AXIS Blue لمستلزمات حمامات السباحة','AXIS Blue pool supplies logo')}" width="1204" height="220"><img class="logo-dark" src="assets/logo-dark-web.png" alt="${t('شعار AXIS Blue لمستلزمات حمامات السباحة','AXIS Blue pool supplies logo')}" width="1204" height="220"></picture>`;
  const cartDrawer = `<div id="cart-backdrop" class="cart-backdrop" hidden></div>
<aside id="cart-drawer" class="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title" hidden>
 <div class="cart-drawer-header">
  <h2 id="cart-drawer-title">${t('سلة الشراء','Shopping Cart')}</h2>
  <button type="button" class="icon-button cart-close" id="cart-close" aria-label="${t('إغلاق السلة','Close cart')}">${icon('close')}</button>
 </div>
 <div id="cart-view" class="cart-drawer-body">
  <div id="cart-items" class="cart-items"></div>
  <p id="cart-empty" class="cart-empty">${t('السلة فارغة حاليًا. تصفح المنتجات وأضف ما تحتاجه.','Your cart is empty. Browse products to add items.')}</p>
 </div>
 <form id="checkout-form" class="cart-drawer-body checkout-form" hidden novalidate>
  <button type="button" class="text-link checkout-back" id="checkout-back">${t('العودة للسلة','Back to cart')}</button>
  <div class="checkout-row">
   <label>${t('الاسم الأول','First name')}<input name="first_name" type="text" required autocomplete="given-name"></label>
   <label>${t('الاسم الأخير','Last name')}<input name="last_name" type="text" required autocomplete="family-name"></label>
  </div>
  <label>${t('البريد الإلكتروني','Email')}<input name="email" type="email" required autocomplete="email" placeholder="name@example.com"></label>
  <label>${t('رقم الهاتف (مصر)','Phone number (Egypt)')}<input name="phone" type="tel" required autocomplete="tel" placeholder="01012345678"></label>
  <label>${t('المحافظة / المدينة','City / Governorate')}<input name="city" type="text" required autocomplete="address-level2" placeholder="${t('القاهرة','Cairo')}"></label>
  <label>${t('العنوان بالتفصيل','Delivery address')}<input name="address" type="text" required autocomplete="street-address" placeholder="${t('الحي، الشارع، رقم العقار','District, street, building number')}"></label>
  <label>${t('ملاحظات إضافية (اختياري)','Notes (optional)')}<textarea name="notes" rows="2"></textarea></label>
  <label class="checkout-agree"><input name="agree" type="checkbox" required><span>${t('أوافق على ','I agree to the ')}<a href="${file('terms')}" target="_blank">${t('الشروط والأحكام','Terms & Conditions')}</a>${t(' و',' and ')}<a href="${file('refund-policy')}" target="_blank">${t('سياسة الاسترجاع','Refund Policy')}</a>.</span></label>
  <p id="checkout-error" class="checkout-error" role="alert" hidden></p>
  <button type="submit" class="button primary checkout-submit" id="checkout-submit">${t('متابعة الدفع الآمن عبر Paymob','Proceed to Paymob Checkout')}</button>
 </form>
 <div id="cart-footer" class="cart-drawer-footer" hidden>
  <div class="cart-total"><span>${t('الإجمالي التقديري','Estimated total')}</span><strong id="cart-subtotal">0</strong></div>
  <p class="cart-note">${t('يُؤكَّد السعر النهائي على الخادم عند الدفع عبر Paymob.','Final total is verified on the server during Paymob checkout.')}</p>
  <div class="cart-footer-actions">
   <button type="button" class="button primary" id="cart-proceed">${t('إتمام الطلب','Checkout')}</button>
   <button type="button" class="button outline" id="cart-clear">${t('إفراغ السلة','Clear cart')}</button>
  </div>
 </div>
</aside>`;
  const body = `<!doctype html>
<html lang="${lang}" dir="${en?'ltr':'rtl'}">
<head>
 <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta name="theme-color" content="#2F5278"><title>${name==='index'?t('AXIS Blue — الرئيسية','AXIS Blue — Home'):'AXIS Blue | '+escape(p.title)}</title>
 <meta name="robots" content="${p.noindex?'noindex,follow':'index,follow,max-image-preview:large'}">
 <meta name="description" content="${escape(p.desc)}">
 <link rel="canonical" href="${siteUrl+file(name)}">
 <meta property="og:title" content="AXIS Blue | ${escape(p.title)}"><meta property="og:description" content="${escape(p.desc)}"><meta property="og:type" content="website"><meta property="og:site_name" content="AXIS Blue"><meta property="og:locale" content="${en?'en_GB':'ar_EG'}"><meta property="og:locale:alternate" content="${en?'ar_EG':'en_GB'}"><meta property="og:url" content="${siteUrl+file(name)}"><meta property="og:image" content="${siteUrl}assets/og-axis-blue-v3.jpg"><meta property="og:image:secure_url" content="${siteUrl}assets/og-axis-blue-v3.jpg"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${t('AXIS Blue — تجهيز وتركيب وصيانة ودعم حمامات السباحة','AXIS Blue — pool equipment, installation, maintenance and support')}">
 <meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="AXIS Blue | ${escape(p.title)}"><meta name="twitter:description" content="${escape(p.desc)}"><meta name="twitter:image" content="${siteUrl}assets/og-axis-blue-v3.jpg"><meta name="twitter:image:alt" content="${t('AXIS Blue — تجهيز وتركيب وصيانة ودعم حمامات السباحة','AXIS Blue — pool equipment, installation, maintenance and support')}">
 <link rel="alternate" hreflang="ar" href="${siteUrl+name+'.html'}"><link rel="alternate" hreflang="en" href="${siteUrl+'en-'+name+'.html'}"><link rel="alternate" hreflang="x-default" href="${siteUrl+name+'.html'}"><link rel="icon" href="assets/favicon.png" type="image/png"><link rel="preload" href="assets/fonts/ReadexPro-400.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="assets/fonts/ReadexPro-500.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="assets/fonts/ReadexPro-600.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="assets/fonts/ReadexPro-700.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="styles.css">
 <script src="preferences.js"></script>${p.catalog?'\n <script src="catalog-data.js" defer></script>':''}<script src="script.js" defer></script>
</head>
<body>
 ${sprite}
 <a class="skip-link" href="#main">${t('انتقل إلى المحتوى','Skip to content')}</a>
 <header class="site-header"><div class="container header-inner">
  <a class="brand" href="${file('index')}" aria-label="${t('AXIS Blue — الرئيسية','AXIS Blue home')}">${logo}</a>
  <button class="menu-toggle" type="button" aria-label="${t('القائمة','Menu')}" aria-controls="navigation" aria-expanded="false">${icon('menu')}</button>
  <nav id="navigation" aria-label="${t('التنقل الرئيسي','Main navigation')}">${nav.map(([key,label])=>`<a href="${file(key)}" ${key===active?'aria-current="page"':''}>${label}</a>`).join('')}<div class="nav-contact">${contactLinks}</div></nav>
  <div class="header-tools" dir="${en?'ltr':'rtl'}"><div class="header-contact"><a class="icon-button" href="tel:+201034031505" aria-label="${t('اتصل بنا','Call us')}">${icon('phone',true)}</a><a class="icon-button whatsapp" href="${wa(hello+t('المنتجات والخدمات.','products and services.'))}" target="_blank" rel="noopener noreferrer" aria-label="${t('تواصل عبر واتساب','Chat on WhatsApp')}">${icon('whatsapp',true)}</a></div><div class="preferences"><button class="preference-button cart-toggle" id="cart-toggle" type="button" aria-label="${t('سلة الشراء','Shopping cart')}" aria-controls="cart-drawer" aria-expanded="false">${icon('cart')}<span class="cart-badge" id="cart-count" hidden>0</span></button><button class="preference-button language-toggle" aria-label="${t('Switch to English','التبديل إلى العربية')}" title="${t('Switch to English','التبديل إلى العربية')}" data-alternate="${alternate}" type="button"><span lang="${en?'ar':'en'}">${en?'ع':'EN'}</span></button><button class="preference-button theme-toggle" aria-label="${t('تفعيل الوضع الداكن','Activate dark mode')}" data-dark-label="${t('تفعيل الوضع الداكن','Activate dark mode')}" data-light-label="${t('تفعيل الوضع الفاتح','Activate light mode')}" type="button"><span class="theme-to-light">${icon('sun')}</span><span class="theme-to-dark">${icon('moon')}</span></button></div></div>
 </div></header>
 <main id="main">${p.content}</main>
 <footer class="site-footer container"><div class="footer-identity"><a class="footer-brand" href="${file('index')}">${logo}</a><p>${t('مستلزمات ومعدات حمامات السباحة، من التجهيز والتركيب للصيانة والدعم في التجمع الأول.','Pool equipment and supplies, from selection and installation to maintenance and support in First Settlement.')}</p></div><nav aria-label="${t('روابط الصفحات','Page links')}"><h2 class="mobile-footer-heading">${t('روابط الموقع','Explore')}</h2>${nav.slice(1).map(([key,label])=>`<a href="${file(key)}">${label}</a>`).join('')}</nav><div class="footer-contact"><h2 class="mobile-footer-heading">${t('تواصل معنا','Contact us')}</h2><p class="footer-address">${icon('location',true)}<span>${footerAddress}</span></p>${contactLinks}${facebookLink.replace(icon('facebook'),icon('facebook',true))}</div><div class="footer-policies" aria-label="${t('السياسات القانونية','Policies')}">${policyNav.map(([key,label])=>`<a href="${file(key)}">${label}</a>`).join('')}</div><div class="copyright"><span class="copyright-brand">${logo}</span><p>${t('جميع الحقوق محفوظة © 2026','All rights reserved © 2026')}</p></div></footer>
 ${cartDrawer}
</body></html>`;
  fs.writeFileSync(file(name), arabicCopy(body));
 }
}
fs.writeFileSync('catalog-data.js','// Public catalog facts; original source links are retained in catalog.json.\nwindow.AXIS_CATEGORIES = '+JSON.stringify(categories)+';\nwindow.AXIS_CATALOG = '+JSON.stringify(catalog.map(({id,category,name,nameEn,code,image,specs,price})=>({id,category,name:arabicCopy(name),nameEn,code,image,specs:(specs || []).map(s=>({...s,label:arabicCopy(s.label),value:arabicCopy(s.value)})),...(Number(price)>0?{price:Number(price)}:{})})))+';\n');
console.log(`Generated ${Object.keys({index:1,products:1,services:1,about:1,contact:1,product:1,'refund-policy':1,'shipping-policy':1,'privacy-policy':1,terms:1,'payment-status':1}).length * 2} bilingual pages and ${catalog.length} product records.`);
