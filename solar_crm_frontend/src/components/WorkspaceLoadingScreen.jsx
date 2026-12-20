import { useEffect, useLayoutEffect, useState, useRef } from 'react';
import { Box, Typography } from '@mui/material';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import { companyBranding } from '../utils/companyDocumentBranding';
import defaultLogo from '../assets/images/logo.png';

const fallback = { name: 'Solar CRM', logo: defaultLogo };
function cached(key) { try { return JSON.parse(sessionStorage.getItem(key)) || fallback; } catch { return fallback; } }

export default function WorkspaceLoadingScreen() {
  const { pathname } = useLocation();
  const { token, user } = useAuth();
  const key = `workspace-brand:${window.location.host}:${user?.client_id || 'tenant'}`;
  const [brand, setBrand] = useState(() => cached(key));
  const [visible, setVisible] = useState(false);
  const [failedLogo, setFailedLogo] = useState('');
  const booted = useRef(false);
  const publicPage = pathname === '/' || /^\/(enquire|login|forgot-password|reset-password)(\/|$)/.test(pathname) || /^\/(quote|invoice)\//.test(pathname);
  useLayoutEffect(() => {
    // React owns loading after commit. In StrictMode the initial layout effects
    // replay before the intermediate visible=true state commits; waiting for that
    // state can leave the static HTML overlay above a fully rendered workspace.
    document.getElementById('workspace-boot')?.remove();
  }, [visible, publicPage, token]);

  useEffect(() => {
    if (!token || publicPage) return;
    let active = true;
    setBrand(cached(key));
    const update = settings => {
      if (!active || !settings || typeof settings !== 'object') return;
      const parsed = companyBranding(settings);
      const previous = cached(key);
      const hasLogo = ['company_logo', 'logo_url', 'logo'].some(field => Object.hasOwn(settings, field));
      const next = { name: settings.company_name ? parsed.name : previous.name, logo: hasLogo ? parsed.logo || defaultLogo : previous.logo || defaultLogo };
      setBrand(next);
      try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* Loading works without storage. */ }
    };
    const interceptor = api.interceptors.response.use(response => {
      if (/\/settings(?:\/logo)?\/?$/.test(response.config.url || '')) {
        update(response.data?.data || response.data);
        if (response.config.method !== 'get') api.get('/settings').catch(() => {});
      }
      return response;
    });
    api.get('/settings').catch(() => {});
    return () => { active = false; api.interceptors.response.eject(interceptor); };
  }, [token, key, publicPage]);

  useLayoutEffect(() => {
    if (!token) { booted.current = false; setVisible(false); return; }
    if (publicPage || booted.current) { setVisible(false); return; }
    booted.current = true;
    let active = true, collecting = true, idle;
    const pending = new Set();
    setVisible(true);
    const finish = () => { if (active) { collecting = false; setVisible(false); } };
    const settle = config => {
      if (!pending.delete(config)) return;
      if (!pending.size) { clearTimeout(idle); idle = setTimeout(finish, 100); }
    };
    const request = api.interceptors.request.use(config => {
      if (collecting && (config.method || 'get').toLowerCase() === 'get') {
        clearTimeout(idle); pending.add(config);
      }
      return config;
    });
    const response = api.interceptors.response.use(result => { settle(result.config); return result; }, error => { settle(error.config); return Promise.reject(error); });
    // Pages without a data request should never stay behind a loading screen.
    idle = setTimeout(() => { if (!pending.size) finish(); }, 350);
    const safety = setTimeout(finish, 20000);
    return () => { active = false; collecting = false; clearTimeout(idle); clearTimeout(safety); api.interceptors.request.eject(request); api.interceptors.response.eject(response); };
  }, [pathname, token, publicPage]);

  if (!visible) return null;
  return <Box role="status" aria-live="polite" aria-label="Loading your workspace" sx={{ position: 'fixed', inset: 0, zIndex: theme => theme.zIndex.modal + 10, bgcolor: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', px: 3 }}>
    <Box sx={{ textAlign: 'center', width: '100%', maxWidth: 420 }}>
      <Box component="img" src={failedLogo === brand.logo ? defaultLogo : brand.logo} onError={() => setFailedLogo(brand.logo)} alt="Company logo" draggable={false} sx={{ width: 112, height: 112, objectFit: 'contain', mb: 3, userSelect: 'none' }}/>
      <Typography sx={{ color: '#111827', fontSize: { xs: 18, sm: 21 }, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', overflowWrap: 'anywhere' }}>{brand.name}</Typography>
      <Typography sx={{ mt: 1.5, color: '#64748B', fontSize: 14 }}>Loading your workspace…</Typography>
      <Box aria-hidden="true" sx={{ display: 'flex', justifyContent: 'center', gap: 1, mt: 2.5, '@keyframes workspacePulse': { '0%, 80%, 100%': { opacity: 0.3, transform: 'translateY(0)' }, '40%': { opacity: 1, transform: 'translateY(-5px)' } } }}>
        {[0, 1, 2].map(dot => <Box key={dot} sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: 'primary.main', animation: 'workspacePulse 1.2s infinite ease-in-out', animationDelay: `${dot * 0.15}s`, '@media (prefers-reduced-motion: reduce)': { animation: 'none', opacity: 0.6 } }}/>) }
      </Box>
    </Box>
  </Box>;
}
