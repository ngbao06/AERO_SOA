import { useState, useEffect } from 'react';

/**
 * Điều hướng client-side SPA không làm tải lại trang
 * @param {string} to Đường dẫn đích kèm query params (vd: /flights?from=HAN&to=SGN)
 */
export function navigate(to) {
  if (typeof window === 'undefined') return;
  if (to.startsWith('http://') || to.startsWith('https://')) {
    window.location.href = to;
    return;
  }
  window.history.pushState(null, '', to);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Hook theo dõi pathname và query parameters thời gian thực
 */
export function useCurrentRoute() {
  const [route, setRoute] = useState(() => ({
    pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
    search: typeof window !== 'undefined' ? window.location.search : '',
    query: typeof window !== 'undefined' ? Object.fromEntries(new URLSearchParams(window.location.search)) : {},
  }));

  useEffect(() => {
    const handleLocationChange = () => {
      setRoute({
        pathname: window.location.pathname,
        search: window.location.search,
        query: Object.fromEntries(new URLSearchParams(window.location.search)),
      });
    };

    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, []);

  return route;
}

