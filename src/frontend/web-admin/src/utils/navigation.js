import { useState, useEffect } from 'react';

export const ADMIN_BASE_PATH = (import.meta.env.BASE_URL || '/admin/').replace(/\/+$/, '');

export function stripBasePath(pathname) {
  if (!pathname) return '/';
  if (ADMIN_BASE_PATH && (pathname === ADMIN_BASE_PATH || pathname.startsWith(`${ADMIN_BASE_PATH}/`))) {
    const stripped = pathname.slice(ADMIN_BASE_PATH.length);
    return stripped || '/';
  }
  return pathname;
}

export function withBasePath(to) {
  if (!to || to.startsWith('http://') || to.startsWith('https://')) {
    return to;
  }
  if (!ADMIN_BASE_PATH) return to;
  if (to === ADMIN_BASE_PATH || to.startsWith(`${ADMIN_BASE_PATH}/`) || to.startsWith(`${ADMIN_BASE_PATH}?`)) {
    return to;
  }
  const normalized = to.startsWith('/') ? to : `/${to}`;
  return `${ADMIN_BASE_PATH}${normalized}`;
}

/**
 * Điều hướng client-side SPA không làm tải lại trang
 * @param {string} to Đường dẫn đích
 */
export function navigate(to) {
  if (typeof window === 'undefined') return;
  if (to.startsWith('http://') || to.startsWith('https://')) {
    window.location.href = to;
    return;
  }
  window.history.pushState(null, '', withBasePath(to));
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Hook theo dõi pathname và query parameters
 */
export function useCurrentRoute() {
  const [route, setRoute] = useState(() => ({
    pathname: typeof window !== 'undefined' ? stripBasePath(window.location.pathname) : '/dashboard',
    search: typeof window !== 'undefined' ? window.location.search : '',
    query: typeof window !== 'undefined' ? Object.fromEntries(new URLSearchParams(window.location.search)) : {},
  }));

  useEffect(() => {
    const handleLocationChange = () => {
      setRoute({
        pathname: stripBasePath(window.location.pathname),
        search: window.location.search,
        query: Object.fromEntries(new URLSearchParams(window.location.search)),
      });
    };

    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, []);

  return route;
}

