/* ============================================================
   MapShop — download-manager.js
   Reads the signed download token issued by the Cloudflare Worker
   (format: <titleB64>.<timestamp>.<urlB64>.<hmac>) and shows its
   details. The REAL check (HMAC signature + 7-day expiry) is done
   by the Worker at GET /download/<token> — this file never
   trusts the token by itself; it only sends the user there.
   ============================================================ */
(function () {
  // Worker origin. Set window.MAPSHOP_WORKER_URL before this script
  // loads if the worker runs on a different domain than the shop.
  var WORKER_URL = (window.MAPSHOP_WORKER_URL || 'https://mapshop-webhook.waapno.workers.dev/').replace(/\/$/, '');
  var TTL_SECONDS = 604800; // 7 days — must match the Worker

  function b64UrlDecode(s) {
    var pad = '='.repeat((4 - (s.length % 4)) % 4);
    var bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /** Token from /download/<token>, ?token=, ?t= or #<token>. */
  function getTokenFromUrl() {
    var q = new URLSearchParams(location.search);
    var t = q.get('token') || q.get('t');
    if (!t && location.hash.length > 1) t = location.hash.slice(1);
    if (!t) {
      var last = location.pathname.split('/').pop();
      if (last && !/\.html?$/i.test(last)) t = last;
    }
    return t ? decodeURIComponent(t) : null;
  }

  /** Decode + basic sanity checks. Returns null if malformed or expired. */
  function validateAndUseToken(token) {
    token = token || getTokenFromUrl();
    if (!token) return null;
    var parts = token.split('.');
    if (parts.length !== 4 || !/^[0-9a-f]{64}$/i.test(parts[3])) return null;
    var ts = parseInt(parts[1], 10);
    if (!ts) return null;
    var expiresAt = new Date((ts + TTL_SECONDS) * 1000);
    if (Date.now() > expiresAt.getTime()) return null;
    var title;
    try { title = b64UrlDecode(parts[0]) || 'Your purchase'; } catch (e) { return null; }
    return {
      token: token,
      productTitle: title,
      expiresAt: expiresAt.toISOString(),
      maxDownloads: 1,   // the Worker does not count downloads;
      accessCount: 0,    // the link is valid unlimited times for 7 days
      downloadUrl: WORKER_URL + '/download/' + encodeURIComponent(token)
    };
  }

  window.MapShopDownloadMgr = {
    getTokenFromUrl: getTokenFromUrl,
    validateAndUseToken: validateAndUseToken
  };
})();
