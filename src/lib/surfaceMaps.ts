import { CanvasTexture, NoColorSpace, RepeatWrapping } from 'three';

/** Tileable material data, generated once locally without external assets. */
export function surfaceMaps(kind: 'plaster' | 'stone', repeatX: number, repeatY = repeatX) {
  const size = 256;
  const height = new Float32Array(size * size);
  let seed = 73;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = seed / 4294967296;
      const wave = Math.sin(x / size * Math.PI * 8 + Math.sin(y / size * Math.PI * 4));
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
      height[y * size + x] = kind === 'stone'
        ? (edge < 3 ? 0.15 + edge * 0.2 : 0.85 + wave * 0.025 + grain * 0.03)
        : 0.5 + grain * 0.12 + wave * 0.035;
    }
  }
  const create = (normal: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const pixels = ctx.createImageData(size, size);
    const at = (x: number, y: number) => height[((y + size) % size) * size + (x + size) % size];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        if (normal) {
          const dx = (at(x - 1, y) - at(x + 1, y)) * 1.5;
          const dy = (at(x, y - 1) - at(x, y + 1)) * 1.5;
          const length = Math.hypot(dx, dy, 1);
          pixels.data[i] = (dx / length * 0.5 + 0.5) * 255;
          pixels.data[i + 1] = (dy / length * 0.5 + 0.5) * 255;
          pixels.data[i + 2] = (1 / length * 0.5 + 0.5) * 255;
        } else {
          const value = kind === 'stone' ? (at(x, y) < 0.8 ? 235 : 135 + at(x, y) * 35) : 220 + at(x, y) * 25;
          pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
        }
        pixels.data[i + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = NoColorSpace;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    texture.anisotropy = 8;
    return texture;
  };
  return { normalMap: create(true), roughnessMap: create(false) };
}
