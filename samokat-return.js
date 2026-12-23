'use strict';
(() => {
  const params = new URLSearchParams(location.search);
  history.replaceState(null, '', location.pathname);
  if (self !== top) return;
  try {
    const key = 'pv-samokat-pending';
    const pending = JSON.parse(sessionStorage.getItem(key) || 'null');
    const code = params.get('code');
    if (pending && !pending.code && pending.state && params.get('state') === pending.state &&
        (!params.has('iss') || params.get('iss') === 'https://auth.samokat.ru') &&
        Date.now() - pending.at < 600000) {
      sessionStorage.setItem(key, JSON.stringify({
        ...pending, code: !params.has('error') && code && code.length < 4096 ? code : null, returned: true
      }));
    }
  } finally {
    location.replace('./');
  }
})();
