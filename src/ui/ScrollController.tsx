import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { cameraSettings, sceneProgress, scenes } from '../config/camera';
import { motion, scrollApi, useStore } from '../store/useStore';
import { useMotionReduced } from '../lib/motion';

gsap.registerPlugin(ScrollTrigger);

const trackHeight = `${100 + (scenes.length - 1) * cameraSettings.scrollPerTransition * 100}vh`;

/**
 * يربط تمرير الصفحة بتقدّم الرحلة:
 * عنصر طويل فارغ (#journey) يمنح الصفحة طول تمرير حقيقياً، و ScrollTrigger يحوّله إلى
 * قيمة 0–1 تقرؤها الكاميرا. Lenis ينعّم عجلة الفأرة، ويُعطَّل مع prefers-reduced-motion.
 */
export function ScrollController() {
  const reducedMotion = useMotionReduced();

  useEffect(() => {
    const lenis = reducedMotion ? null : new Lenis({ lerp: 0.1, wheelMultiplier: 0.85 });
    const tick = (time: number) => lenis?.raf(time * 1000);
    if (lenis) {
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }

    const trigger = ScrollTrigger.create({
      trigger: '#journey',
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => {
        motion.scroll = self.progress;
      },
    });

    let locks = 0;
    scrollApi.lock = (locked) => {
      locks = Math.max(0, locks + (locked ? 1 : -1));
      if (locks > 0) lenis?.stop();
      else lenis?.start();
      document.documentElement.style.overflow = locks > 0 ? 'hidden' : '';
    };
    // القفز يغيّر موضع التمرير فوراً؛ الكاميرا نفسها تنتقل على المسار بسرعة محدودة فلا يحدث قفز بصري
    scrollApi.goToScene = (index) => {
      const max = ScrollTrigger.maxScroll(window);
      const y = sceneProgress(Math.min(Math.max(index, 0), scenes.length - 1)) * max;
      if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
      else window.scrollTo(0, y);
      motion.scroll = max ? y / max : 0;
    };

    const onKey = (e: KeyboardEvent) => {
      const { activeProject, activeDemo, scene, entered, cleanView } = useStore.getState();
      if (cleanView || activeProject || activeDemo || !entered || (e.target as HTMLElement)?.closest('input, textarea')) return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        scrollApi.goToScene(scene + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        scrollApi.goToScene(scene - 1);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      gsap.ticker.remove(tick);
      trigger.kill();
      lenis?.destroy();
      scrollApi.lock = () => {};
      scrollApi.goToScene = () => {};
      document.documentElement.style.overflow = '';
    };
  }, [reducedMotion]);

  return <div id="journey" style={{ height: trackHeight, pointerEvents: 'none' }} aria-hidden="true" />;
}
