import React, { useEffect } from 'react';
import { Moon, Sun } from 'lucide-react';

const STORAGE_KEY = 'foliofill-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function readChoice(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveChoice(theme: string | null) {
  try {
    if (theme) localStorage.setItem(STORAGE_KEY, theme);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked; the theme still changes for this visit
  }
}

/**
 * Follows the system theme until the user picks the other one. Picking the theme the
 * system already uses goes back to following it. The script in index.html sets the
 * first theme before the page paints.
 */
export const ThemeToggle: React.FC = () => {
  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const followSystem = () => {
      if (!readChoice()) document.documentElement.classList.toggle('dark', media.matches);
    };
    media.addEventListener('change', followSystem);
    return () => media.removeEventListener('change', followSystem);
  }, []);

  const handleToggle = () => {
    const dark = document.documentElement.classList.toggle('dark');
    const matchesSystem = dark === window.matchMedia(DARK_QUERY).matches;
    saveChoice(matchesSystem ? null : dark ? 'dark' : 'light');
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      title="Switch between light and dark theme"
      aria-label="Switch between light and dark theme"
      className="p-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-brand"
    >
      <Moon className="w-4 h-4 dark:hidden" />
      <Sun className="w-4 h-4 hidden dark:block" />
    </button>
  );
};
