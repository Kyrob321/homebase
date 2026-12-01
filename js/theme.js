import { get } from './store.js';

export function applyTheme() {
  const s = get();
  const t = s.theme;
  const root = document.documentElement;
  const dark = t.mode === 'dark' || t.mode === 'black' || (t.mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = t.mode === 'black' ? 'black' : dark ? 'dark' : 'light';
  root.dataset.font = t.font;
  root.dataset.density = s.density;
  root.style.setProperty('--accent', t.accent);
  root.style.setProperty('--r', `${t.radius}px`);
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg').trim() || '#000';
}

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

// The content area starts right under the top bar, whatever its height on this phone.
function sizeHeader() {
  const h = document.getElementById('top');
  if (h) document.documentElement.style.setProperty('--hdr', `${h.offsetHeight}px`);
}
addEventListener('resize', sizeHeader);
addEventListener('orientationchange', () => setTimeout(sizeHeader, 300));
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sizeHeader); else sizeHeader();
setTimeout(sizeHeader, 500);
