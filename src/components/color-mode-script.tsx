const COLOR_MODE_SCRIPT = `
(function () {
  try {
    var stored = localStorage.getItem('vyral-color-mode');
    var mode = stored === 'light' || stored === 'dark' ? stored : 'light';
    var resolved = mode === 'system'
      ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : mode;
    document.documentElement.setAttribute('data-mode', resolved);
  } catch (e) {}
})();
`;

export function ColorModeScript() {
  return <script dangerouslySetInnerHTML={{ __html: COLOR_MODE_SCRIPT }} />;
}
