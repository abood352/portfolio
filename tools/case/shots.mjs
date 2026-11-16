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

export const shots = {
  // localStorage applied to every shot unless the shot overrides it
  defaults: { raff: { 'raff-theme': 'light', 'raff-lang': 'ar' } },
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
