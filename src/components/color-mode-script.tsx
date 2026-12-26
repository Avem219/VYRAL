const COLOR_MODE_SCRIPT = `
(function () {
  try {
    var stored = localStorage.getItem('vyral-color-mode');
    var mode = stored === 'light' || stored === 'dark' ? stored : 'light';
    var resolved = mode === 'system'
      ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : mode;
    document.documentElement.setAttribute('data-mode', resolved);
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    if (!themeMeta) { themeMeta = document.createElement('meta'); themeMeta.setAttribute('name', 'theme-color'); document.head.appendChild(themeMeta); }
    themeMeta.setAttribute('content', resolved === 'light' ? '#f4f5f7' : '#0a0b0d');
  } catch (e) {}
})();
`;

export function ColorModeScript() {
  return <script dangerouslySetInnerHTML={{ __html: COLOR_MODE_SCRIPT }} />;
}
