import { useStore } from '../store/useStore';

/**
 * المشاريع التي لها نموذج تفاعلي. كل نموذج ملف في src/demos/apps/<id>.tsx
 * يُحمَّل عند فتحه فقط، فلا يزيد حجم الصفحة الأولى.
 * الرابط المباشر لأي نموذج: /#demo/<id>
 */
export const demoIds = [
  'jamiaty', 'sarraf', 'kawader', 'manhal', 'masar', 'nabd', 'mawid', 'midad',
  'nuqta', 'mizan', 'safqa', 'jard', 'amlak', 'injaz', 'sanad', 'rasd', 'diyafa', 'mahara',
  'mishwar', 'azm', 'miftah', 'rihla', 'baqala', 'fasli', 'usta', 'nama', 'bayti', 'ataa',
  'mazad', 'tawila', 'tabib', 'ikhtibar', 'maarid', 'balagh', 'khabar', 'mufakkira', 'mubawwab', 'qaima',
  'tahlil', 'hafila', 'mahatta', 'muamala', 'mashhad', 'sahaba', 'azya', 'kaaka', 'sakina', 'iltihaq',
  'shahn', 'mihrab', 'nagham', 'taqwim', 'itr', 'hirfa', 'umuma', 'mawqi', 'satha', 'tatawwu',
  'rabit', 'aada', 'wasfa', 'qatta', 'jura', 'athath', 'markabati', 'istibyan', 'hamla', 'istidafa',
  'baqa', 'masroof', 'rashaqa', 'jiwar', 'manasik', 'dawr', 'tabkha', 'sira', 'qasima', 'hawala',
  'ibtisama', 'maqar', 'jawla', 'qadiya', 'wasl', 'zina', 'wala', 'hissa', 'alif', 'saffa',
  'farah', 'tawqi', 'jadwala', 'tafsil', 'jumla', 'taghtiya', 'fasila', 'naqla', 'maqad', 'wazifa',
  'shams', 'qatra', 'hasala', 'mudarris', 'tard', 'hadaf', 'tawzif', 'takhayyul', 'adad', 'ghaseel',
  'bawaba', 'mutqin', 'mandoob', 'tashira', 'dawam', 'safha', 'shariha', 'luhum', 'nisab', 'huruf',
  'lamaa', 'multaqa', 'mushtarayat', 'muashshir', 'siyana', 'bunn', 'tamweel', 'lisan', 'warsha',
  'mujib',
] as const;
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
