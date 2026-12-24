/** Browser-side exports: file downloads (CSV, calendar) and the clipboard. */

function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** a leading formula character is neutralised so a pasted name never runs in a spreadsheet */
const cell = (v: string | number) => {
  const s = String(v);
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** UTF-8 with a BOM, so spreadsheet apps read Arabic correctly */
export const downloadCsv = (name: string, rows: (string | number)[][]) => download(name, '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
const icsText = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');

export function downloadIcs(name: string, e: { title: string; start: string; minutes: number; location?: string; note?: string }) {
  const start = Date.parse(e.start);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sada//Tickets//AR',
    'BEGIN:VEVENT',
    `UID:${stamp(start)}-${name}`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + e.minutes * 60e3)}`,
    `SUMMARY:${icsText(e.title)}`,
    ...(e.location ? [`LOCATION:${icsText(e.location)}`] : []),
    ...(e.note ? [`DESCRIPTION:${icsText(e.note)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  download(name, lines.join('\r\n'), 'text/calendar;charset=utf-8');
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
