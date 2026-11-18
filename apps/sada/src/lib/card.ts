/** Card checks for the demo payment form (nothing is stored or sent: the order body carries only the method). */
export function luhn(num: string) {
  let sum = 0;
  let alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = Number(num[i]);
    if (alt) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    alt = !alt;
  }
  return num.length > 0 && sum % 10 === 0;
}

export const digits = (s: string) => s.replace(/\D/g, '');
/** `4111111111111111` → `4111 1111 1111 1111` */
export const groupCard = (s: string) => digits(s).slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
/** `1230` or `12/30` → `12/30` */
export const fmtExpiry = (s: string) => {
  const d = digits(s).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

export type CardErrors = { number?: 'len' | 'luhn'; expiry?: 'invalid' | 'expired'; cvv?: 'invalid'; name?: 'required' };

export function validateCard(c: { number: string; expiry: string; cvv: string; name: string }, now = new Date()): CardErrors {
  const out: CardErrors = {};
  const n = digits(c.number);
  if (n.length < 13 || n.length > 19) out.number = 'len';
  else if (!luhn(n)) out.number = 'luhn';
  const m = /^(\d{2})\/(\d{2})$/.exec(c.expiry);
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) out.expiry = 'invalid';
  else {
    const y = 2000 + Number(m[2]);
    const mo = Number(m[1]);
    if (y < now.getFullYear() || (y === now.getFullYear() && mo < now.getMonth() + 1)) out.expiry = 'expired';
  }
  if (!/^\d{3,4}$/.test(c.cvv)) out.cvv = 'invalid';
  if (c.name.trim().length < 2) out.name = 'required';
  return out;
}
