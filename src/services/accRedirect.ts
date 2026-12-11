/**
 * Safeguarded redirect from Standalone DATK to DAZN ACC Portal:
 * - Disabled if running inside an iframe (e.g. inside ACC single-spa AccIframeWrapper)
 * - Disabled on localhost / 127.0.0.1
 * - Controlled by build flag VITE_ENFORCE_ACC_REDIRECT (must be 'true')
 * - Bypassed if URL has ?standalone=true or ?direct=1 (persisted in sessionStorage)
 * - Dynamically routes to:
 *     Stage: https://acc.dazn-stage.com/datk
 *     Prod:  https://acc.indazn.com/datk
 */
export function checkAccRedirect(): boolean {
  if (typeof window === 'undefined') return false;

  const searchParams = new URLSearchParams(window.location.search);

  // 1. If running inside an iframe or loaded via ACC wrapper, NEVER redirect!
  if (window.self !== window.top || searchParams.has('acc_embedded')) {
    return false;
  }

  const hostname = window.location.hostname;

  // 2. Never redirect local development
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return false;
  }

  // 3. Build-time / environment flag check (defaults to false)
  const isEnforced = import.meta.env.VITE_ENFORCE_ACC_REDIRECT === 'true';
  if (!isEnforced) {
    return false;
  }

  // 4. URL parameter escape hatch (?standalone=true or ?direct=1)
  if (searchParams.get('standalone') === 'false') {
    sessionStorage.removeItem('datk_standalone_bypass');
  } else if (
    searchParams.get('standalone') === 'true' ||
    searchParams.get('direct') === '1' ||
    searchParams.has('bypass')
  ) {
    sessionStorage.setItem('datk_standalone_bypass', 'true');
    return false;
  }

  if (sessionStorage.getItem('datk_standalone_bypass') === 'true') {
    return false;
  }

  // 5. Dynamic environment-aware ACC portal destination
  // Stage: acc.dazn-stage.com/datk
  // Prod:  acc.indazn.com/datk
  const isStage = hostname.includes('stage');
  const targetPortal = isStage
    ? 'https://acc.dazn-stage.com/datk'
    : 'https://acc.indazn.com/datk';

  window.location.replace(targetPortal);
  return true;
}

