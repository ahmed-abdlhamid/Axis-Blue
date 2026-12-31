// Apply before first paint; storage may be unavailable when opened as a local file.
document.documentElement.classList.add('js');
try {
  const queryTheme = location.protocol === 'file:' ? new URLSearchParams(location.search).get('theme') : null;
  const saved = queryTheme === 'dark' || queryTheme === 'light' ? queryTheme : localStorage.getItem('axis-theme');
  document.documentElement.dataset.theme = saved === 'dark' || saved === 'light'
    ? saved : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
} catch {
  document.documentElement.dataset.theme = 'light';
}

// Vercel Web Analytics & Speed Insights (served from same origin; preserves strict CSP script-src 'self').
if (/^https?:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.si = window.si || function () { (window.siq = window.siq || []).push(arguments); };
  for (const src of ['/_vercel/insights/script.js', '/_vercel/speed-insights/script.js']) {
    const script = document.createElement('script');
    script.defer = true;
    script.src = src;
    document.head.appendChild(script);
  }
}
