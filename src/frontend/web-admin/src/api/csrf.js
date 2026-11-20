export const getCsrfToken = () => {
  if (typeof document === 'undefined') return null;
  const prefix = 'aero_csrf_token=';
  const entry = document.cookie.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : null;
};

export const isUnsafeMethod = (method = 'GET') =>
  !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
