import { useStore } from '../store/useStore';

/**
 * المشاريع التي لها نموذج تفاعلي. كل نموذج ملف في src/demos/apps/<id>.tsx
 * يُحمَّل عند فتحه فقط، فلا يزيد حجم الصفحة الأولى.
 * الرابط المباشر لأي نموذج: /#demo/<id>
 */
export const demoIds = ['jamiaty', 'sarraf', 'kawader', 'manhal', 'masar', 'nabd', 'mawid', 'midad'] as const;
export type DemoId = (typeof demoIds)[number];

export const hasDemo = (id: string): id is DemoId => (demoIds as readonly string[]).includes(id);

const HASH = '#demo/';

export function demoFromHash(): DemoId | null {
  if (typeof location === 'undefined' || !location.hash.startsWith(HASH)) return null;
  const id = decodeURIComponent(location.hash.slice(HASH.length).split('/')[0]);
  return hasDemo(id) ? id : null;
}

export function openDemo(id: DemoId) {
  if (!location.hash.startsWith(HASH + id)) history.pushState(null, '', HASH + id);
  useStore.setState({ activeDemo: id });
}

export function closeDemo() {
  if (location.hash.startsWith(HASH)) history.pushState(null, '', location.pathname + location.search);
  useStore.setState({ activeDemo: null });
}
