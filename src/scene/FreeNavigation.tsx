import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Vector3 } from 'three';
import { scrollApi, useStore } from '../store/useStore';

export function FreeNavigation() {
  const { camera, gl, setEvents } = useThree();
  const clean = useStore((s) => s.cleanView);
  const controls = useRef<OrbitControls | null>(null);
  const keys = useRef(new Set<string>());
  const movement = useRef({ forward: new Vector3(), right: new Vector3(), offset: new Vector3() });

  useEffect(() => {
    if (!clean) return;
    scrollApi.lock(true);
    setEvents({ enabled: false });
    const dim = document.getElementById('stage-dim');
    if (dim) dim.style.opacity = '0';
    const element = gl.domElement;
    const previousTouchAction = element.style.touchAction;
    const previousCursor = document.body.style.cursor;
    document.body.style.cursor = '';
    element.style.touchAction = 'none';
    const orbit = new OrbitControls(camera, element);
    orbit.target.copy(camera.position).add(camera.getWorldDirection(new Vector3()).multiplyScalar(5));
    orbit.enableDamping = true;
    orbit.minDistance = 0.3;
    orbit.maxDistance = 65;
    orbit.screenSpacePanning = true;
    orbit.update();
    controls.current = orbit;
    const exit = () => useStore.setState({ cleanView: false });
    let lastTap = { time: 0, x: 0, y: 0 };
    const onTouch = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' || !event.isPrimary) return;
      const time = performance.now();
      if (time - lastTap.time < 300 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 24) exit();
      lastTap = { time, x: event.clientX, y: event.clientY };
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Shift'].includes(event.key)) {
        event.preventDefault();
        keys.current.add(event.key);
      }
      if (event.key === 'Escape') exit();
      if (event.key === '+' || event.key === '=' || event.key === '-') {
        event.preventDefault();
        camera.position.sub(orbit.target).multiplyScalar(event.key === '-' ? 1.15 : 1 / 1.15).clampLength(orbit.minDistance, orbit.maxDistance).add(orbit.target);
        orbit.update();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => keys.current.delete(event.key);
    const clearKeys = () => keys.current.clear();
    const onVisibility = () => { if (document.hidden) clearKeys(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', onVisibility);
    element.addEventListener('dblclick', exit);
    element.addEventListener('pointerup', onTouch);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', onVisibility);
      clearKeys();
      element.removeEventListener('dblclick', exit);
      element.removeEventListener('pointerup', onTouch);
      orbit.dispose();
      controls.current = null;
      element.style.touchAction = previousTouchAction;
      document.body.style.cursor = previousCursor;
      scrollApi.lock(false);
      setEvents({ enabled: true });
    };
  }, [clean, camera, gl, setEvents]);

  useFrame((_, dt) => {
    const orbit = controls.current;
    if (!orbit) return;
    const pressed = keys.current;
    const x = Number(pressed.has('ArrowRight')) - Number(pressed.has('ArrowLeft'));
    const z = Number(pressed.has('ArrowUp')) - Number(pressed.has('ArrowDown'));
    if (x || z) {
      const { forward, right, offset } = movement.current;
      // الحركة على مستوى الأرض وباتجاه النظر، مع إبقاء ارتفاع الكاميرا ثابتاً.
      forward.set(0, 0, -1).applyQuaternion(camera.quaternion).setY(0).normalize();
      right.set(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize();
      offset.copy(forward).multiplyScalar(z).addScaledVector(right, x).normalize();
      offset.multiplyScalar(Math.min(dt, 0.05) * (pressed.has('Shift') ? 7 : 3));
      camera.position.add(offset);
      orbit.target.add(offset);
    }
    orbit.update();
  });
  return null;
}
