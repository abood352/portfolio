import { toggleTheme, useStore } from '../store/useStore';

/** زر تبديل الثيم (شمس/قمر). يُستخدم في الوضعين 3D والمبسط. */
export function ThemeToggle({ className }: { className?: string }) {
  const theme = useStore((s) => s.theme);
  const dark = theme === 'dark';
  return (
    <button
      className={className}
      onClick={toggleTheme}
      aria-label={dark ? 'التبديل إلى الثيم الفاتح' : 'التبديل إلى الثيم الداكن'}
      title={dark ? 'ثيم فاتح' : 'ثيم داكن'}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4.2" />
            <path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7" />
          </>
        ) : (
          <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2Z" />
        )}
      </svg>
    </button>
  );
}
