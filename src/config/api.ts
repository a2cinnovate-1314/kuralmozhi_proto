/**
 * Resolves the backend API base URL safely across local dev/Docker and Render Static Site deployments.
 * - Locally (Vite proxy / Docker Nginx): VITE_API_BASE_URL is unset (''), so requests stay same-origin (/api/...).
 * - Production (Render Static Site): reads VITE_API_BASE_URL (accepting either full https:// URL or host).
 */
export function getApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}
