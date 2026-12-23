// Explicit single restaurant selector for a public menu, never followed automatically.
export function menuVariant(url) {
  return (
    /^\/(?:carta|menu)\/?$/i.test(url.pathname) &&
    /^\?restaurante=[a-z0-9][a-z0-9_-]{0,59}$/i.test(url.search)
  );
}
