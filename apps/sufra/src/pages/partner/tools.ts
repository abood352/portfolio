/** Kitchen ticket (80mm), WhatsApp text and CSV export. Operator output is always Arabic. */
import type { Order } from '../../api/types';

const money = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2)} ر.س`;
const clock = (iso: string) => new Date(iso).toLocaleTimeString('ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
const paid = (o: Order) => (o.payment.method === 'cash' ? 'نقد عند الاستلام' : 'مدفوع بالبطاقة');
const lineText = (x: Order['lines'][number]) =>
  `${x.qty}× ${x.name.ar}${x.optionNames.length ? ` (${x.optionNames.map((n) => n.ar).join('، ')})` : ''}${x.note ? `\nملاحظة: ${x.note}` : ''}`;

export function ticketText(o: Order) {
  return [
    `طلب ${o.number} · ${clock(o.createdAt)}`,
    o.customer ? [o.customer.name, o.customer.phone?.replace('+966', '0')].filter(Boolean).join(' · ') : '',
    `${o.address.district}، ${o.address.street}، ${o.address.details}`,
    ...o.lines.map(lineText),
    `الإجمالي: ${money(o.totals.total)} · ${paid(o)}`,
  ]
    .filter(Boolean)
    .join('\n');
}

const escape = (s: string) => s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));

export function printTicket(o: Order) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;inline-size:0;block-size:0;border:0';
  frame.srcdoc = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><style>@page{size:80mm auto;margin:3mm}body{inline-size:72mm;margin:0;font:14px/1.6 sans-serif;white-space:pre-wrap}</style><body>${escape(ticketText(o))}</body></html>`;
  frame.onload = () => {
    frame.contentWindow!.onafterprint = () => frame.remove();
    frame.contentWindow!.print();
  };
  document.body.appendChild(frame);
}

const STATUS: Partial<Record<Order['status'], string>> = { delivered: 'مسلّم', cancelled: 'ملغي', rejected: 'مرفوض' };

export function exportCsv(orders: Order[], from: string, to: string) {
  // a leading =+-@ would run as a formula in a spreadsheet
  const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const day = (o: Order) => new Date(o.createdAt).toLocaleDateString('en-CA');
  const rows: (string | number)[][] = [['رقم الطلب', 'التاريخ', 'الأصناف', 'الدفع', 'المجموع', 'الخصم', 'الضريبة', 'الحالة']];
  for (const o of orders)
    rows.push([o.number, `${day(o)} ${clock(o.createdAt)}`, o.lines.map((x) => `${x.qty}× ${x.name.ar}`).join('، '), o.payment.method === 'cash' ? 'نقد' : 'بطاقة', o.totals.subtotal, o.totals.discount, o.totals.vat, STATUS[o.status] ?? o.status]);
  rows.push([], ['اليوم', 'نقد', 'بطاقة']);
  for (const d of [...new Set(orders.map(day))].sort()) {
    const sum = (cash: boolean) => orders.filter((o) => day(o) === d && o.status === 'delivered' && (o.payment.method === 'cash') === cash).reduce((n, o) => n + o.totals.subtotal - o.totals.discount, 0);
    rows.push([d, sum(true).toFixed(2), sum(false).toFixed(2)]);
  }
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `orders-${from}_${to}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
