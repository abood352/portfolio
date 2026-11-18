import { useStore } from '../store/useStore';

/** Effective reduced-motion flag: OS preference or the user's «تقليل المؤثرات» toggle. */
export const motionReduced = () => {
  const s = useStore.getState();
  return s.reducedMotion || s.reduceEffects;
};

export const useMotionReduced = () => useStore((s) => s.reducedMotion || s.reduceEffects);
