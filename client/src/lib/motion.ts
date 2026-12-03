/**
 * Briefly enables color transitions across the page so switching the theme or
 * accent fades instead of snapping. Respects `prefers-reduced-motion` via CSS.
 */
let themeTimer: number | undefined;

export function animateThemeChange() {
  const root = document.documentElement;
  root.classList.add('theme-changing');

  if (themeTimer !== undefined) window.clearTimeout(themeTimer);
  themeTimer = window.setTimeout(() => {
    root.classList.remove('theme-changing');
    themeTimer = undefined;
  }, 320);
}
