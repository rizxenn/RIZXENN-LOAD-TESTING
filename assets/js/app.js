const path = location.pathname.replace(/\.html$/, '') || '/';
document.querySelectorAll('nav a').forEach((a) => { if (a.getAttribute('href') === path) a.classList.add('active'); });
window.Rizxenn = {
  settings() { try { return JSON.parse(localStorage.getItem('rizxenn-settings') || '{}'); } catch { return {}; } },
  saveHistory(test) {
    const items = JSON.parse(localStorage.getItem('rizxenn-history') || '[]').filter((x) => x.id !== test.id);
    items.unshift(test); localStorage.setItem('rizxenn-history', JSON.stringify(items.slice(0, 100)));
  },
};
