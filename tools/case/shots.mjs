// Screens captured for each project's case study (see capture.mjs).
// `storage` is written to localStorage before the page loads (language, theme, cart…).
const clickText = (text) => async (page) => {
  await page.evaluate((t) => [...document.querySelectorAll('button')].find((b) => b.innerText.includes(t))?.click(), text);
  await new Promise((r) => setTimeout(r, 2500));
};

const raffCart = JSON.stringify({ lines: [{ productId: 'p019', variantId: 'p019-1', qty: 1 }, { productId: 'p013', variantId: 'p013-1', qty: 2 }, { productId: 'p001', variantId: 'p001-1', qty: 1 }], coupon: 'RAFF10' });

const raffAddress = {
  'raff-co-email': JSON.stringify({ v: 'reem@raff.test' }),
  'raff-co-address': JSON.stringify({ name: 'ريم الشهري', phone: '0551234567', city: 'الرياض', district: 'الملقا', street: 'طريق أنس بن مالك', building: '8241', postal: '13521', shortCode: 'RHMA8241' }),
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Dar: open the first result of the current search, or light up a card's pin on the map
const darOpenFirst = async (page) => {
  await sleep(1200);
  await page.evaluate(() => document.querySelector('main article h3 a')?.click());
  await sleep(1800);
};
// Sada: open a section of the seat map and select two free seats side by side
const sadaPickSeats = async (page) => {
  await sleep(900);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('أفراد وأصدقاء'))?.click());
  await sleep(900);
  const sections = (await page.$$('svg [role=button]:not([aria-disabled=true])')) ?? [];
  await sections[Math.min(2, Math.max(0, sections.length - 1))]?.click();
  await sleep(1500);
  // best-available picks two adjacent seats; clicking one more seat shows the live selection state
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('اقترح لي المقاعد'))?.click());
  await sleep(1200);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /اختيار هذه المقاعد/.test(b.innerText))?.click());
  await sleep(900);
};
// Mawid: open the first doctor of the current results
const mawidOpenFirst = async (page) => {
  await sleep(1300);
  await page.evaluate(() => document.querySelector('main article a[href*="/doctor/"]')?.click());
  await sleep(1800);
};
// Nuzul: open the first result with this weekend's dates already picked
const nuzulOpenWeekend = async (page) => {
  await sleep(1200);
  await page.evaluate(() => {
    const href = document.querySelector('main article h3 a')?.getAttribute('href')?.split('?')[0];
    let d = new Date();
    while (d.getDay() !== 4) d = new Date(d.getTime() + 864e5);
    const iso = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
    const out = new Date(d.getTime() + 2 * 864e5);
    if (href) location.hash = href.replace(/^#/, '') + '?checkIn=' + iso(d) + '&checkOut=' + iso(out);
  });
  await sleep(2200);
};
const darHover = async (page) => {
  await sleep(1200);
  const card = await page.$('main article:nth-of-type(2)');
  await card?.hover();
  await sleep(500);
};
const clickSel = (sel) => async (page) => {
  await page.evaluate((s) => document.querySelector(s)?.click(), sel);
};

const sufraCart = JSON.stringify({
  restaurantId: 'r1',
  restaurantSlug: 'bayt-alkabsa',
  restaurantName: { ar: 'بيت الكبسة', en: 'Bayt Al-Kabsa' },
  lines: [
    { key: 'r1-kabsa-chicken|riceAdd:daqoos;riceSize:double', itemId: 'r1-kabsa-chicken', qty: 1, selections: { riceSize: ['double'], riceAdd: ['daqoos'] } },
    { key: 'r1-sambosa|', itemId: 'r1-sambosa', qty: 2, selections: {} },
    { key: 'r1-laban|', itemId: 'r1-laban', qty: 2, selections: {} },
  ],
  coupon: 'SUFRA20',
  tip: 5,
});

export const shots = {
  // localStorage applied to every shot unless the shot overrides it
  defaults: { raff: { 'raff-theme': 'light', 'raff-lang': 'ar' }, sufra: { 'sufra-theme': 'light', 'sufra-lang': 'ar' }, dar: { 'dar-theme': 'light', 'dar-lang': 'ar' }, nuzul: { 'nuzul-theme': 'light', 'nuzul-lang': 'ar' }, mawid: { 'mawid-theme': 'light', 'mawid-lang': 'ar' }, qist: { 'qist-theme': 'light', 'qist-lang': 'ar' }, sada: { 'sada-theme': 'light', 'sada-lang': 'ar' }, midad: { 'midad-theme': 'light', 'midad-lang': 'ar' } },
  // Sufra tells a story across shots: sign in → order → the restaurant accepts in its own tab → courier on the map
  sufra: [
    { name: 'cover', hash: '#/', width: 1280, height: 720 },
    { name: 'home', hash: '#/' },
    { name: 'restaurant', hash: '#/r/bayt-alkabsa' },
    { name: 'item', hash: '#/r/alhay-burger', run: async (page) => {
      await page.evaluate(() => [...document.querySelectorAll('main article button')].find((b) => b.getAttribute('aria-label')?.length)?.click());
      await sleep(900);
    } },
    { name: 'step-login', capture: false, hash: '#/login', run: async (page) => {
      await clickText('عميلة')(page);
      await sleep(1500);
    } },
    { name: 'cart', keep: true, storage: { 'sufra-cart': sufraCart }, hash: '#/cart', wait: 2200 },
    { name: 'step-place', keep: true, capture: false, hash: '#/cart', run: async (page) => {
      await sleep(1500);
      await page.evaluate(() => [...document.querySelectorAll('aside button')].find((b) => b.innerText.includes('اطلب'))?.click());
      await sleep(3000);
    } },
    { name: 'partner', keep: true, hash: '#/partner', run: async (page) => {
      await clickText('دخول')(page);
      await clickText('مدير المطعم')(page);
      await sleep(2500);
    } },
    { name: 'step-accept', keep: true, capture: false, hash: '#/partner', run: async (page) => {
      await sleep(1500);
      await page.evaluate(() => [...document.querySelectorAll('article button')].find((b) => b.innerText.includes('قبول'))?.click());
      await sleep(2000);
      await page.evaluate(() => [...document.querySelectorAll('article button')].find((b) => b.innerText.includes('جاهز'))?.click());
      await sleep(1500);
    } },
    { name: 'track', keep: true, hash: '#/orders', run: async (page) => {
      await sleep(1500);
      await clickSel('a[data-live]')(page);
      await sleep(14000);
    } },
    { name: 'm-track', keep: true, device: 'mobile', hash: '#/orders', run: async (page) => {
      await sleep(1500);
      await clickSel('a[data-live]')(page);
      await sleep(3000);
    } },
    { name: 'partner-stats', keep: true, hash: '#/partner/stats', wait: 2500 },
    { name: 'm-home', device: 'mobile', hash: '#/' },
    { name: 'm-restaurant', device: 'mobile', hash: '#/r/alhay-burger' },
    { name: 'home-dark-en', hash: '#/', storage: { 'sufra-lang': 'en', 'sufra-theme': 'dark' } },
  ],
// Dar: search on the map → a listing with its finance tools → book a viewing → the broker confirms it
  dar: [
    { name: 'cover', hash: '#/search?purpose=sale&city=riyadh', width: 1280, height: 720, run: darHover },
    { name: 'home', hash: '#/' },
    { name: 'search', hash: '#/search?purpose=sale&city=riyadh', run: darHover },
    { name: 'listing', hash: '#/search?purpose=sale&city=riyadh&type=villa&sort=deal', run: darOpenFirst },
    { name: 'mortgage', hash: '#/search?purpose=sale&city=riyadh&type=villa&sort=deal', run: async (page) => {
      await darOpenFirst(page);
      await page.evaluate(() => document.querySelector('main section[aria-labelledby=h-market]')?.scrollIntoView({ block: 'start' }));
      await sleep(900);
    } },
    { name: 'compare', hash: '#/search?purpose=sale&city=riyadh', run: async (page) => {
      await sleep(1200);
      await page.evaluate(() => [...document.querySelectorAll('main article button')].filter((b) => b.innerText.includes('قارن')).slice(0, 3).forEach((b) => b.click()));
      await page.evaluate(() => (location.hash = '#/compare'));
      await sleep(1800);
    } },
    { name: 'step-seeker', capture: false, hash: '#/login', run: async (page) => {
      await clickText('سلطان')(page);
      await sleep(3500);
    } },
    { name: 'book', keep: true, hash: '#/search?purpose=rent&city=jeddah', run: async (page) => {
      await sleep(4000);
      await darOpenFirst(page);
      await clickText('احجز معاينة')(page);
      await page.evaluate(() => [...document.querySelectorAll('dialog [role=radio]')].filter((x) => /\d:\d\d/.test(x.innerText) && !x.disabled)[2]?.click());
      await sleep(600);
    } },
    { name: 'step-send', keep: true, capture: false, hash: '#/search?purpose=rent&city=jeddah', run: async (page) => {
      await darOpenFirst(page);
      await clickText('احجز معاينة')(page);
      await page.evaluate(() => [...document.querySelectorAll('dialog [role=radio]')].filter((x) => /\d:\d\d/.test(x.innerText) && !x.disabled)[2]?.click());
      await clickText('أرسل الطلب')(page);
    } },
    { name: 'viewings', keep: true, hash: '#/viewings' },
    { name: 'step-agent', keep: true, capture: false, hash: '#/agent', run: async (page) => {
      await clickText('الدخول بحساب وسيط')(page);
      await clickText('فيصل')(page);
      await sleep(4000);
    } },
    { name: 'agent', keep: true, hash: '#/agent', wait: 2000 },
    { name: 'agent-leads', keep: true, hash: '#/agent/leads' },
    { name: 'wizard', keep: true, hash: '#/agent/new', run: async (page) => {
      await clickText('التالي')(page);
      const box = await page.$eval('main svg[role=application]', (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width * 0.45, y: r.y + r.height * 0.4 }; });
      await page.mouse.click(box.x, box.y);
      await sleep(800);
    } },
    { name: 'listing-dark-en', hash: '#/search?purpose=sale&city=riyadh&type=villa&sort=deal', storage: { 'dar-lang': 'en', 'dar-theme': 'dark' }, run: darOpenFirst },
    { name: 'm-home', device: 'mobile', hash: '#/' },
    { name: 'm-map', device: 'mobile', hash: '#/search?purpose=sale&city=riyadh', run: async (page) => {
      await sleep(1000);
      await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'الخريطة')?.click());
      await sleep(1200);
    } },
    { name: 'm-listing', device: 'mobile', hash: '#/search?purpose=sale&city=riyadh&type=villa&sort=deal', run: darOpenFirst },
  ],
  // Nuzul: weekend dates → a chalet's calendar → pay with Tabby → today's door code → the host's calendar
  // Mawid: find a doctor → pick a slot (prayer break shown) → book for the child → check-in code → reception timeline
  // Qist: calculator → partner store → pay in 4 → my plans (a late one) → merchant dashboard and refund
  // Sada: find an event → pick a section → choose seats → pay → rotating-QR ticket → organizer scanner
  midad: [
    { name: 'cover', hash: '#/', width: 1280, height: 720 },
    { name: 'home', hash: '#/' },
    { name: 'chat', hash: '#/chat?q=' + encodeURIComponent('اكتب لي رسالة رسمية لطلب إجازة'), wait: 9000 },
    { name: 'chat-actions', hash: '#/chat?q=' + encodeURIComponent('اكتب منشورًا عن افتتاح مقهى جديد'), wait: 9000, run: async (page) => { await sleep(9000); await clickText('أكثر ودّية')(page); await sleep(2500); } },
    { name: 'templates', hash: '#/templates' },
    { name: 'template', hash: '#/templates', run: async (page) => { await sleep(600); await page.evaluate(() => document.querySelector('main a[href*="templates/"]')?.click()); await sleep(1500); } },
    { name: 'step-login', capture: false, hash: '#/login', run: async (page) => { await sleep(600); await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('0566666666'))?.click()); await sleep(1800); await page.evaluate(() => document.querySelector('form button[type=submit]')?.click()); await sleep(2500); } },
    { name: 'doc', keep: true, hash: '#/docs', run: async (page) => { await sleep(900); await clickText('مستند جديد')(page); await sleep(2500); await page.evaluate(() => { const t = document.querySelector('main textarea'); if (t) { const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, 'مسوّدة خطاب الشكر' + String.fromCharCode(10) + String.fromCharCode(10) + 'أتقدّم بجزيل الشكر لفريق العمل على جهودهم خلال هذا الربع، فقد كان لعملهم أثر واضح في نجاح المشروع.'); t.dispatchEvent(new Event('input', { bubbles: true })); } }); await sleep(2500); } },
    { name: 'docs', keep: true, hash: '#/docs', wait: 1500 },
    { name: 'history', keep: true, hash: '#/history', wait: 1500 },
    { name: 'usage', keep: true, hash: '#/usage', wait: 1500 },
    { name: 'chat-dark-en', theme: 'dark', hash: '#/chat?q=' + encodeURIComponent('write a short thank-you note to my team'), storage: { 'midad-theme': 'dark', 'midad-lang': 'en' }, wait: 9000 },
    { name: 'm-home', device: 'mobile', hash: '#/' },
    { name: 'm-chat', device: 'mobile', hash: '#/chat?q=' + encodeURIComponent('اكتب منشورًا عن افتتاح مقهى جديد'), wait: 9000 },
    { name: 'm-templates', device: 'mobile', hash: '#/templates' },
  ],
  sada: [
    { name: 'cover', hash: '#/', width: 1280, height: 720 },
    { name: 'home', hash: '#/' },
    { name: 'events', hash: '#/events' },
    { name: 'event', hash: '#/events/ufuq-nakheel-r14' },
    { name: 'step-fan', capture: false, hash: '#/login', run: async (page) => {
      await clickText('ريان')(page);
    } },
    { name: 'seats-overview', keep: true, hash: '#/events/ufuq-nakheel-r14/seats', run: async (page) => {
      await sleep(900);
      await clickText('أفراد وأصدقاء')(page);
      await sleep(900);
    } },
    { name: 'seats-section', keep: true, hash: '#/events/ufuq-nakheel-r14/seats', run: sadaPickSeats },
    { name: 'checkout', keep: true, hash: '#/events/ufuq-nakheel-r14/seats', run: async (page) => {
      await sadaPickSeats(page);
      await clickText('تابع للدفع')(page);
      await sleep(1200);
      await clickText('تابع على أي حال')(page);
      await sleep(2500);
    } },
    { name: 'tickets', keep: true, hash: '#/tickets', wait: 2000 },
    { name: 'ticket', keep: true, hash: '#/tickets', run: async (page) => {
      await sleep(900);
      await page.evaluate(() => document.querySelector('main a[href*="/tickets/"]')?.click());
      await sleep(2200);
    } },
    { name: 'queue', keep: true, hash: '#/events/nabd-al-ufuq-2026/queue', run: async (page) => {
      await sleep(900);
      await clickText('انضم')(page);
      await sleep(1800);
    } },
    { name: 'step-organizer', capture: false, hash: '#/login?as=organizer', run: async (page) => {
      await page.evaluate(() => { localStorage.clear(); localStorage.setItem('sada-theme', 'light'); localStorage.setItem('sada-lang', 'ar'); });
      await page.reload({ waitUntil: 'networkidle0' });
      await sleep(600);
      await clickText('موجة')(page);
    } },
    { name: 'organizer', keep: true, hash: '#/organizer', wait: 2200 },
    { name: 'organizer-event', keep: true, hash: '#/organizer', run: async (page) => {
      await sleep(900);
      await page.evaluate(() => document.querySelector('main a[href*="/organizer/event/"]')?.click());
      await sleep(2500);
    } },
    { name: 'scanner', keep: true, hash: '#/organizer/scanner', run: async (page) => {
      await sleep(900);
      await page.evaluate(() => [...document.querySelectorAll('main button')].find((b) => /محاكاة|تجربة/.test(b.innerText))?.click());
      await sleep(1200);
    } },
    { name: 'seats-dark-en', hash: '#/events/ufuq-nakheel-r14', storage: { 'sada-lang': 'en', 'sada-theme': 'dark' } },
    { name: 'm-home', device: 'mobile', hash: '#/' },
    { name: 'm-event', device: 'mobile', hash: '#/events/ufuq-nakheel-r14' },
    { name: 'm-events', device: 'mobile', hash: '#/events' },
  ],
  qist: [
    { name: 'cover', hash: '#/', width: 1280, height: 720 },
    { name: 'home', hash: '#/' },
    { name: 'stores', hash: '#/stores' },
    { name: 'store', hash: '#/stores/s1' },
    { name: 'step-shopper', capture: false, hash: '#/login', run: async (page) => {
      await clickText('لمى')(page);
    } },
    { name: 'checkout', keep: true, hash: '#/pay/s1-p1', run: async (page) => {
      await sleep(800);
      await page.evaluate(() => document.querySelector('main input[type=checkbox]')?.click());
      await sleep(300);
    } },
    { name: 'checkout-card', keep: true, hash: '#/pay/s2-p1', run: async (page) => {
      await sleep(800);
      await page.evaluate(() => [...document.querySelectorAll('main input[type=radio]')].find((r) => (r.closest('label') ?? r.parentElement)?.innerText.includes('بطاقة جديدة'))?.click());
      await sleep(500);
      const inputs = await page.$('main input:not([type=checkbox]):not([type=radio])');
      if (inputs.length >= 3) {
        await inputs[inputs.length - 3].type('4000000000000002');
        await inputs[inputs.length - 2].type('1229');
        await inputs[inputs.length - 1].type('123');
      }
      await sleep(400);
    } },
    { name: 'plans', keep: true, hash: '#/plans', wait: 2200 },
    { name: 'plan', keep: true, hash: '#/plans', run: async (page) => {
      await sleep(900);
      await page.evaluate(() => document.querySelector('main a[href*="/plans/"]')?.click());
      await sleep(1800);
    } },
    { name: 'upcoming', keep: true, hash: '#/upcoming' },
    { name: 'wallet', keep: true, hash: '#/wallet' },
    { name: 'verify', keep: true, hash: '#/verify' },
    { name: 'step-merchant', capture: false, hash: '#/login?as=merchant', run: async (page) => {
      await page.evaluate(() => { localStorage.clear(); localStorage.setItem('qist-theme', 'light'); localStorage.setItem('qist-lang', 'ar'); });
      await page.reload({ waitUntil: 'networkidle0' });
      await sleep(600);
      await clickText('مجوهرات')(page);
    } },
    { name: 'merchant', keep: true, hash: '#/merchant', wait: 2200 },
    { name: 'merchant-order', keep: true, hash: '#/merchant/orders', run: async (page) => {
      await sleep(900);
      await page.evaluate(() => document.querySelector('main tbody tr button')?.click());
      await sleep(1000);
    } },
    { name: 'merchant-settlements', keep: true, hash: '#/merchant/settlements' },
    { name: 'home-dark-en', hash: '#/', storage: { 'qist-lang': 'en', 'qist-theme': 'dark' } },
    { name: 'm-home', device: 'mobile', hash: '#/' },
    { name: 'm-store', device: 'mobile', hash: '#/stores/s1' },
  ],
  mawid: [
    { name: 'cover', hash: '#/', width: 1280, height: 720 },
    { name: 'home', hash: '#/' },
    { name: 'doctors', hash: '#/doctors?specialty=dental' },
    { name: 'doctor', hash: '#/doctors?specialty=dental', run: mawidOpenFirst },
    { name: 'step-patient', capture: false, hash: '#/login', run: async (page) => {
      await clickText('مريضة: هند')(page);
    } },
    { name: 'book', keep: true, hash: '#/doctors?specialty=dermatology', run: async (page) => {
      await mawidOpenFirst(page);
      await page.evaluate(() => [...document.querySelectorAll('main button')].filter((x) => /\d:\d\d/.test(x.innerText) && !x.disabled)[1]?.click());
      await sleep(400);
      await clickText('متابعة الحجز')(page);
      await sleep(900);
      await page.evaluate(() => [...document.querySelectorAll('main [role=radio]')][1]?.click());
      await clickText('التالي')(page);
      await sleep(500);
      await clickText('التالي')(page);
      await sleep(500);
    } },
    { name: 'appointments', keep: true, hash: '#/appointments' },
    { name: 'appointment', keep: true, hash: '#/appointments', run: async (page) => {
      await sleep(700);
      await page.evaluate(() => [...document.querySelectorAll('main li a')].find((a) => a.closest('li').innerText.includes('اليوم'))?.click());
      await sleep(1800);
    } },
    { name: 'family', keep: true, hash: '#/family' },
    { name: 'step-reception', capture: false, hash: '#/login', run: async (page) => {
      await page.evaluate(() => { localStorage.removeItem('mawid-token'); localStorage.removeItem('mawid-user'); });
      await page.reload({ waitUntil: 'networkidle0' });
      await sleep(600);
      await clickText('استقبال')(page);
    } },
    { name: 'clinic', keep: true, hash: '#/clinic', wait: 2200 },
    { name: 'clinic-panel', keep: true, hash: '#/clinic', run: async (page) => {
      await sleep(900);
      await page.evaluate(() => document.querySelector('main button[data-status="checked_in"]')?.click());
      await sleep(700);
    } },
    { name: 'clinic-stats', keep: true, hash: '#/clinic/stats', wait: 2200 },
    { name: 'doctor-dark-en', hash: '#/doctors?specialty=cardiology', storage: { 'mawid-lang': 'en', 'mawid-theme': 'dark' }, run: mawidOpenFirst },
    { name: 'm-home', device: 'mobile', hash: '#/' },
    { name: 'm-doctor', device: 'mobile', hash: '#/doctors?specialty=pediatrics', run: mawidOpenFirst },
    { name: 'm-doctors', device: 'mobile', hash: '#/doctors?specialty=dental' },
  ],
  nuzul: [
    { name: 'cover', hash: '#/', width: 1280, height: 720 },
    { name: 'home', hash: '#/' },
    { name: 'dates', hash: '#/', run: async (page) => {
      await clickText('أي تاريخ')(page);
      await clickText('هذا الويكند')(page);
    } },
    { name: 'search', hash: '#/search?city=riyadh' },
    { name: 'unit', hash: '#/search?city=jeddah&category=chalet', run: nuzulOpenWeekend },
    { name: 'calendar', hash: '#/search?city=jeddah&category=chalet', run: async (page) => {
      await nuzulOpenWeekend(page);
      await page.evaluate(() => document.querySelector('#h-cal')?.scrollIntoView({ block: 'start' }));
      await page.evaluate(() => window.scrollBy(0, -90));
      await sleep(700);
    } },
    { name: 'step-guest', capture: false, hash: '#/login', run: async (page) => {
      await clickText('ضيف: نواف')(page);
    } },
    { name: 'checkout', keep: true, hash: '#/search?city=jeddah&category=chalet', run: async (page) => {
      await nuzulOpenWeekend(page);
      await page.evaluate(() => [...document.querySelectorAll('aside button')].find((b) => /احجز|أرسل/.test(b.innerText))?.click());
      await sleep(1800);
      await page.evaluate(() => [...document.querySelectorAll('label')].find((l) => l.innerText.includes('تابي'))?.click());
      await page.type('input[placeholder="مثلاً NUZUL50"]', 'NUZUL50');
      await clickText('تطبيق')(page);
    } },
    { name: 'trip-today', keep: true, hash: '#/trips', run: async (page) => {
      await sleep(800);
      await page.evaluate(() => [...document.querySelectorAll('main li')].find((l) => l.innerText.includes('إقامتك الآن'))?.querySelector('h2 a')?.click());
      await sleep(1800);
    } },
    { name: 'trips', keep: true, hash: '#/trips' },
    { name: 'review', keep: true, hash: '#/trips?tab=past', run: async (page) => {
      await sleep(800);
      await page.evaluate(() => document.querySelector('main li h2 a')?.click());
      await sleep(1500);
      await page.evaluate(() => document.querySelectorAll('main [role=radio]')[4]?.click());
      await page.type('main textarea', 'المسبح نظيف والجلسة الخارجية وقت المغرب ما لها حل');
      await sleep(300);
    } },
    { name: 'step-host', capture: false, hash: '#/login?as=host', run: async (page) => {
      await clickText('مضيفة: مشاعل')(page);
    } },
    { name: 'host', keep: true, hash: '#/host', wait: 2000 },
    { name: 'host-calendar', keep: true, hash: '#/host/calendar', run: async (page) => {
      await sleep(1000);
      await page.evaluate(() => {
        const d = [...document.querySelectorAll('main [data-date]')].filter((b) => !b.disabled && !b.dataset.taken);
        d[8]?.click();
        d[10]?.click();
      });
      await sleep(400);
      await page.type('main aside input[type=number]', '1850');
    } },
    { name: 'host-units', keep: true, hash: '#/host/units' },
    { name: 'unit-dark-en', hash: '#/search?city=alula&category=camp', storage: { 'nuzul-lang': 'en', 'nuzul-theme': 'dark' }, run: nuzulOpenWeekend },
    { name: 'm-home', device: 'mobile', hash: '#/' },
    { name: 'm-unit', device: 'mobile', hash: '#/search?city=jeddah&category=chalet', run: nuzulOpenWeekend },
    { name: 'm-search', device: 'mobile', hash: '#/search?city=riyadh' },
  ],
  raff: [
    { name: 'cover', hash: '#/', width: 1280, height: 720 },
    { name: 'home', hash: '#/', fullPage: false },
    { name: 'shop', hash: '#/shop?category=pottery,hospitality' },
    { name: 'product', hash: '#/p/najdi-dallah' },
    { name: 'checkout', hash: '#/checkout?step=payment', storage: { 'raff-cart': raffCart }, session: raffAddress },
    { name: 'admin', hash: '#/login', run: async (page) => {
      await clickText('مدير المتجر')(page);
    } },
    { name: 'product-dark-en', hash: '#/p/sadu-cushion', storage: { 'raff-lang': 'en', 'raff-theme': 'dark' } },
    { name: 'm-home', device: 'mobile', hash: '#/' },
    { name: 'm-product', device: 'mobile', hash: '#/p/mashrabiya-lantern' },
    { name: 'm-cart', device: 'mobile', hash: '#/', storage: { 'raff-cart': raffCart }, run: async (page) => {
      await page.evaluate(() => document.getElementById('cart-button')?.click());
      await new Promise((r) => setTimeout(r, 1500));
    } },
  ],
};
