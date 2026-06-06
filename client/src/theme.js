/**
 * Light/dark theme preference, persisted in localStorage and applied via a
 * `data-theme` attribute on <html> so CSS variables can switch.
 */
const THEME_KEY = 'playground_theme'

export function getStoredTheme() {
  const stored = localStorage.getItem(THEME_KEY)
  return stored === 'light' || stored === 'dark' ? stored : 'dark'
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
  localStorage.setItem(THEME_KEY, theme)
}
