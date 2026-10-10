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
 * خط الموقع «المراعي» (Almarai، ترخيص OFL) مضمَّن محلياً فيراه كل الزوار.
 * يُستخدم للواجهة ولنصوص الشاشات المرسومة داخل المشهد. يطابق --font في styles/tokens.css.
 */
export const fontFamily = '"Almarai", "Segoe UI", Tahoma, sans-serif';

/** أوزان المراعي المتاحة: 400 و700 و800 (الوزن 500 يُعرض بـ400). */
export const canvasFont = (weight: 400 | 500 | 700, sizePx: number) =>
  `${weight} ${sizePx}px ${fontFamily}`;
