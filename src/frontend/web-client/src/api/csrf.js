export const getCsrfToken = () => {
  if (typeof document === 'undefined') return '';
  const prefix = 'aero_csrf_token=';
  const entry = document.cookie.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : '';
};

export const isMutation = (method = 'get') =>
  !['get', 'head', 'options'].includes(String(method).toLowerCase());
