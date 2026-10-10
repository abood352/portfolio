/**
 * Design tokens.
 * الألوان منقولة حرفياً من دليل الهوية البصرية السورية (syrian.zone/syid)،
 * ولا يُضاف أي لون خارج هذه اللوحة إلى المشهد أو الواجهة.
 * القيم نفسها معرّفة كمتغيرات CSS في styles/tokens.css.
 */
export const palette = {
  forest: { light: '#428177', base: '#054239', deep: '#002623' },
  wheat: { light: '#edebe0', base: '#b9a779', deep: '#988561' },
  umber: { light: '#6b1f2a', base: '#4a151e', deep: '#260f14' },
  charcoal: { white: '#ffffff', base: '#3d3a3b', deep: '#161616' },
} as const;

/**
 * الخط: "قمرة" (itf Qomra Arabic) هو خط الهوية لكنه مدفوع، فلا يُضمَّن في المشروع
 * إلا بعد توفير ملفات WOFF2 مرخّصة (انظر README). يُستخدم محلياً إن وُجد على الجهاز،
 * وإلا فالبديل المفتوح المصدر IBM Plex Sans Arabic المضمَّن محلياً.
 */
export const fontFamily =
  '"Qomra", "Qomra Local", "IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif';

export const canvasFont = (weight: 400 | 500 | 700, sizePx: number) =>
  `${weight} ${sizePx}px ${fontFamily}`;
