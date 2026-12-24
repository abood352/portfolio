import { toast } from '@pf/core/react/toast';
import { addDays } from '../api/util';
import type { T } from './fmt';

function save(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** UTF-8 with a BOM so spreadsheet apps read Arabic correctly */
export function downloadCsv(name: string, rows: string[][]) {
  const cell = (v: string) => `"${(/^[=+@-]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  save(name, '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
}

/** all-day events with an alarm one day before */
export function downloadIcs(name: string, events: { uid: string; date: string; title: string }[]) {
  const day = (d: string) => d.replace(/-/g, '');
  const esc = (v: string) => v.replace(/[\\,;]/g, (c) => `\\${c}`);
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const body = events.flatMap((e) => [
    'BEGIN:VEVENT',
    `UID:${e.uid}@qist`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day(e.date)}`,
    `DTEND;VALUE=DATE:${day(addDays(e.date, 1))}`,
    `SUMMARY:${esc(e.title)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-P1D',
    `DESCRIPTION:${esc(e.title)}`,
    'END:VALARM',
    'END:VEVENT',
  ]);
  save(name, ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//qist//schedule//AR', ...body, 'END:VCALENDAR'].join('\r\n'), 'text/calendar;charset=utf-8');
}

export async function copyText(text: string, t: T) {
  try {
    await navigator.clipboard.writeText(text);
    toast(t('common.copied'));
  } catch {
    toast(t('common.copyFailed'), { tone: 'err' });
  }
}
