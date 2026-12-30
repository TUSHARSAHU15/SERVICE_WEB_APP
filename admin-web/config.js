// Auto-detect API URL for single-server, local dev, and Vercel deployments.
// Override anytime with ?api=http://... or localStorage.adminApiBase.
(function () {
  var paramApi = new URLSearchParams(window.location.search).get('api');
  var storedApi = localStorage.getItem('adminApiBase');
  if (paramApi || storedApi) {
    window.API_BASE_URL = (paramApi || storedApi).replace(/\/+$/, '');
    return;
  }
  var host = window.location.hostname;
  var port = window.location.port;
  if (host === 'apna-mistri-admin.vercel.app') {
    window.API_BASE_URL = 'https://apna-mistri-api.vercel.app/api';
    return;
  }
  var isLocal =
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (isLocal && port && port !== '4000') {
    window.API_BASE_URL = 'http://' + host + ':4000/api';
    return;
  }
  // Single-server default (e.g. http://localhost:4000/admin or custom domain /admin)
  window.API_BASE_URL = window.location.origin + '/api';
})();
