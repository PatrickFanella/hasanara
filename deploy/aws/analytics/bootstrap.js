// Loads the Rybbit tracker on hasanara.tv. Keep in step with the shared
// bootstrap.js of umami-site-proxy on the production server.
(() => {
  if (location.hostname !== 'hasanara.tv' || window.__subcultRybbit) return;
  // Links that sign someone in or act for them: the address itself is a secret.
  const secretPath = /\/(tickets|reset-password|verify-email|magic-link|invite)\/[^/]+|\/(consent\/confirm|oauth|auth)(\/|$)/i;
  const secretQuery = /[?&#](token|code|state|secret|ticket|signature|sig|access_token|id_token|refresh_token)=/i;
  if (secretPath.test(location.pathname) || secretQuery.test(location.search + location.hash)) return;
  window.__subcultRybbit = true;

  const script = document.createElement('script');
  script.defer = true;
  script.src = '/_rb/script.js?siteId=65a57357746f';
  script.dataset.skipPatterns = JSON.stringify(['re:' + secretPath.source]);
  document.head.appendChild(script);

  const send = (name, data) => window.rybbit?.event?.(name, data);
  document.addEventListener('submit', (event) => {
    if (event.target.querySelector?.('input[type="search"], input[name="q"], input[name="query"], input[name="search"]')) send('search_used', { method: 'form' });
  }, true);
  document.addEventListener('play', (event) => {
    const media = event.target.tagName?.toLowerCase();
    if (['audio', 'video'].includes(media)) send('play_started', { media_type: media });
  }, true);
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    let path;
    try { path = new URL(link.href, location.origin).pathname; } catch { return; }
    if (link.hasAttribute('download') || /\.(pdf|epub|mp3|mp4|ogg|wav|zip)$/i.test(path)) send('download_started', { path });
  }, true);
})();
