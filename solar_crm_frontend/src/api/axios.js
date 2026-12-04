import axios from 'axios';
const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';
const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});
let refreshing;
export function refreshAuthentication() {
  if (!refreshing)
    refreshing = (async () => {
      const run = async () => {
        const before = localStorage.getItem('token');
        try {
          const r = await axios.post(`${baseURL}/auth/refresh`, {}, { withCredentials: true });
          localStorage.setItem('token', r.data.token);
          if (r.data.user) localStorage.setItem('user', JSON.stringify(r.data.user));
          window.dispatchEvent(new Event('crm-token-refreshed'));
          return r.data.token;
        } catch (e) {
          if (e.response?.status === 409) {
            await new Promise((r) => setTimeout(r, 250));
            const next = localStorage.getItem('token');
            if (next && next !== before) return next;
          }
          throw e;
        }
      };
      return window.navigator.locks ? navigator.locks.request('crm-auth-refresh', run) : run();
    })().finally(() => {
      refreshing = null;
    });
  return refreshing;
}
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (
    token &&
    !/^\/auth\/(login|refresh|forgot-password|reset-password|tenant-info)$/.test(config.url || '')
  )
    config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const config = error.config;
    if (error.response?.status === 401 && config?.headers?.Authorization && !config._authRetry) {
      config._authRetry = true;
      try {
        const token = await refreshAuthentication();
        config.headers.Authorization = `Bearer ${token}`;
        return api.request(config);
      } catch (e) {
        if ([401, 403].includes(e.response?.status))
          window.dispatchEvent(new Event('crm-session-ended'));
        return Promise.reject(e);
      }
    }
    if (error.response?.status === 401 && config?._authRetry)
      window.dispatchEvent(new Event('crm-session-ended'));
    return Promise.reject(error);
  }
);
export default api;