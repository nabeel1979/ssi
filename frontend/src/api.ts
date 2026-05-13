declare global {
  interface Window {
    APP_CONFIG?: { API_BASE_URL?: string }
  }
}

export function apiUrl(path: string): string {
  const base = window.APP_CONFIG?.API_BASE_URL ?? ''
  return `${base}${path}`
}
