import type { ImgHTMLAttributes } from 'react';

export function EagleMark(props: ImgHTMLAttributes<HTMLImageElement>) {
  return <img {...props} src="/brand/eagle.svg" alt="" aria-hidden="true" draggable={false} />;
}
