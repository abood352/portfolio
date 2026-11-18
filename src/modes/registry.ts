import { READY_MODES, type ViewMode } from './ids';

export interface ModeInfo {
  id: ViewMode;
  label: string;
  tagline: string;
  needsWebGL: boolean;
  ready: boolean;
}

/** View modes in display order. `ready` derives from READY_MODES in ./ids. */
const defs: Omit<ModeInfo, 'ready'>[] = [
  { id: '3d', label: 'الجولة ثلاثية الأبعاد', tagline: 'تجوّل في استوديو دمشقي', needsWebGL: true },
  { id: 'simple', label: 'التصفح المبسط', tagline: 'صفحة واحدة خفيفة وسريعة', needsWebGL: false },
  { id: 'desktop', label: 'سطح المكتب', tagline: 'مشاريعي كنوافذ تطبيقات حيّة', needsWebGL: false },
  { id: 'cinematic', label: 'العرض السينمائي', tagline: 'مشاهد كاملة الشاشة تحكي القصة', needsWebGL: true },
  { id: 'particles', label: 'الجسيمات', tagline: 'نسر من آلاف الجسيمات', needsWebGL: true },
  { id: 'hud', label: 'لوحة القيادة', tagline: 'كل شيء في نظرة واحدة', needsWebGL: false },
];

export const modes: ModeInfo[] = defs.map((d) => ({ ...d, ready: READY_MODES.includes(d.id) }));

export function isModeAvailable(mode: ViewMode, webgl: boolean) {
  const info = modes.find((m) => m.id === mode);
  return !!info && info.ready && (webgl || !info.needsWebGL);
}
