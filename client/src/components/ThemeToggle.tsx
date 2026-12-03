import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { animateThemeChange } from '../lib/motion';

function currentTheme(): 'light' | 'dark' {
  return document.documentElement.classList.contains('light') ? 'light' : 'dark';
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>(currentTheme);

  useEffect(() => {
    const light = theme === 'light';
    document.documentElement.classList.toggle('light', light);
    localStorage.setItem('boombox-theme', theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', light ? '#f3f0e6' : '#0a0a0a');
  }, [theme]);

  const next = theme === 'light' ? 'dark' : 'light';

  return (
    <button
      type="button"
      onClick={() => {
        animateThemeChange();
        setTheme((value) => (value === 'light' ? 'dark' : 'light'));
      }}
      className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-ink/5 text-muted transition hover:border-line-strong hover:text-ink active:scale-90"
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      {theme === 'light' ? (
        <Moon key="moon" className="anim-icon-swap h-4 w-4" />
      ) : (
        <Sun key="sun" className="anim-icon-swap h-4 w-4" />
      )}
    </button>
  );
}
