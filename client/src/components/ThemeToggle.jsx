import { useEffect, useState } from 'react';
import { MoonIcon, SunIcon } from './Icons';

const STORAGE_KEY = 'color-scheme';

const getSystemScheme = () => {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

const readStoredScheme = () => {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
};

const syncMeta = (storedScheme) => {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = storedScheme ?? 'light dark';
  }
};

export default function ThemeToggle() {
  const [override, setOverride] = useState(() => readStoredScheme());
  const [systemScheme, setSystemScheme] = useState(() => getSystemScheme());

  useEffect(() => {
    syncMeta(override);
  }, [override]);

  useEffect(() => {
    const mql = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mql) return undefined;

    const handleChange = (event) => {
      setSystemScheme(event.matches ? 'dark' : 'light');
    };
    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== STORAGE_KEY) return;
      const next = event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : null;
      setOverride(next);
      syncMeta(next);
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const renderedScheme = override ?? systemScheme;

  const handleToggle = () => {
    const target = renderedScheme === 'dark' ? 'light' : 'dark';
    const nextOverride = target === systemScheme ? null : target;

    try {
      if (nextOverride) {
        localStorage.setItem(STORAGE_KEY, nextOverride);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Still apply in-memory when storage is unavailable.
    }

    setOverride(nextOverride);
    syncMeta(nextOverride);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      title={renderedScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      className="theme-toggle inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white sm:px-3"
    >
      <span className="theme-when-light items-center gap-1.5">
        <MoonIcon className="h-4 w-4 text-slate-700" />
        <span className="hidden sm:inline">Dark</span>
        <span className="sr-only">Switch to dark theme</span>
      </span>
      <span className="theme-when-dark items-center gap-1.5">
        <SunIcon className="h-4 w-4 text-amber-300" />
        <span className="hidden sm:inline">Light</span>
        <span className="sr-only">Switch to light theme</span>
      </span>
    </button>
  );
}
