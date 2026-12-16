import { createContext, useContext, useEffect, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Snackbar, Stack, Typography } from '@mui/material';
import InstallMobileOutlined from '@mui/icons-material/InstallMobileOutlined';
import IosShareOutlined from '@mui/icons-material/IosShareOutlined';
import AddBoxOutlined from '@mui/icons-material/AddBoxOutlined';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutlined';
import { pwa } from '../pwa';
import ArrowBackOutlined from '@mui/icons-material/ArrowBackOutlined';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { homePath } from '../utils/portalRoles';

const Context = createContext(null);
export function PwaBackButton() {
  const context = useContext(Context), location = useLocation(), navigate = useNavigate(), { user } = useAuth();
  if (!context?.standalone || location.pathname === homePath(user)) return null;
  return <IconButton aria-label="Go back" onClick={() => window.history.state?.idx > 0 ? navigate(-1) : navigate(homePath(user))}
    sx={{ border: '1px solid #E2E8F0', color: '#475569', flexShrink: 0 }}><ArrowBackOutlined fontSize="small" /></IconButton>;
}
export function PwaInstallButton({ compact = false }) {
  const context = useContext(Context);
  if (!context || context.standalone) return null;
  return <Button type="button" variant="outlined" aria-label="Install Solar CRM" onClick={context.open}
    startIcon={compact ? undefined : <InstallMobileOutlined />}
    sx={{ minHeight: 44, minWidth: compact ? 44 : 0, width: '100%', mb: 1, px: compact ? 1 : 1.5, borderColor: '#FED7AA', color: '#C2410C', bgcolor: '#FFF7ED', fontSize: 12 }}>
    {compact ? <InstallMobileOutlined /> : 'Install CRM app'}
  </Button>;
}
export default function PwaExperience({ children }) {
  const [dialog, setDialog] = useState(false), [standalone, setStandalone] = useState(pwa.isStandalone);
  const [online, setOnline] = useState(navigator.onLine), [revision, setRevision] = useState(0), [updateDismissed, setUpdateDismissed] = useState(false);
  const [installError, setInstallError] = useState('');
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  useEffect(() => {
    const update = () => { setStandalone(pwa.isStandalone()); setRevision(n => n + 1); };
    const connected = () => setOnline(navigator.onLine);
    const media = window.matchMedia('(display-mode: standalone)');
    window.addEventListener('crm-pwa-change', update); window.addEventListener('online', connected); window.addEventListener('offline', connected);
    media.addEventListener('change', update);
    return () => { window.removeEventListener('crm-pwa-change', update); window.removeEventListener('online', connected); window.removeEventListener('offline', connected); media.removeEventListener('change', update); };
  }, []);
  const install = async () => {
    const prompt = pwa.prompt;
    if (!prompt) return;
    try {
      await prompt.prompt(); const choice = await prompt.userChoice;
      pwa.prompt = null; setRevision(revision + 1);
      if (choice.outcome === 'accepted') setDialog(false);
    } catch { setInstallError('Use your browser menu and choose Install app or Add to Home Screen.'); }
  };
  const steps = ios ? [
    ['Open this CRM in Safari', 'Use your company’s CRM link in Safari on your iPhone.', <InstallMobileOutlined />],
    ['Tap Share', 'Open Safari’s Share menu (you may find it inside the More menu).', <IosShareOutlined />],
    ['Add to Home Screen', 'Choose Add to Home Screen. Keep Open as Web App enabled if shown, then tap Add.', <AddBoxOutlined />],
    ['Open the new CRM icon', 'Launch Solar CRM from your Home Screen and sign in if asked.', <CheckCircleOutline />],
  ] : [
    ['Open your browser menu', 'Use Chrome, Edge or Safari on your device.', <InstallMobileOutlined />],
    ['Install the app', 'Choose Install app or Add to Home Screen. On Mac Safari, choose File → Add to Dock.', <AddBoxOutlined />],
    ['Launch your workspace', 'Open the new Solar CRM icon. Your company link stays the same.', <CheckCircleOutline />],
  ];
  return <Context.Provider value={{ standalone, open: () => { setInstallError(''); setDialog(true); } }}>
    {children}
    <Dialog open={dialog} onClose={() => setDialog(false)} fullWidth maxWidth="xs" aria-labelledby="pwa-install-title">
      <DialogTitle component="div"><Stack direction="row" sx={{ alignItems: 'center', gap: 1.5 }}>
        <Box component="img" src="/apple-touch-icon.png" alt="Solar CRM" sx={{ width: 52, height: 52, borderRadius: 2, border: '1px solid #E2E8F0' }} />
        <Box sx={{ flex: 1, minWidth: 0 }}><Typography id="pwa-install-title" component="h2" sx={{ fontWeight: 800, fontSize: 19 }}>Your CRM, one tap away</Typography><Typography sx={{ fontSize: 12, color: 'text.secondary', mt: .5 }}>Add Solar CRM to your Home Screen</Typography></Box>
        <IconButton aria-label="Close installation guide" onClick={() => setDialog(false)}><CloseOutlined /></IconButton>
      </Stack></DialogTitle>
      <DialogContent><Stack sx={{ gap: 2 }}>{steps.map(([title, detail, icon], i) => <Stack key={title} direction="row" sx={{ gap: 1.5, alignItems: 'flex-start' }}>
        <Box sx={{ bgcolor: '#FFF1E8', color: '#C2410C', border: '1px solid #FED7AA', borderRadius: 2, width: 40, height: 40, flexShrink: 0, display: 'grid', placeItems: 'center' }}>{icon}</Box>
        <Box><Typography sx={{ fontWeight: 700, fontSize: 13 }}>{i + 1}. {title}</Typography><Typography sx={{ color: 'text.secondary', fontSize: 12, lineHeight: 1.7, mt: .5 }}>{detail}</Typography></Box>
      </Stack>)}</Stack><Alert severity="info" sx={{ mt: 2.5, fontSize: 12 }}>An internet connection is needed for CRM records. Your existing account and permissions stay the same.</Alert>{installError && <Alert severity="warning" sx={{ mt: 1 }}>{installError}</Alert>}</DialogContent>
      <DialogActions><Button variant="outlined" onClick={() => setDialog(false)}>Got it</Button>{pwa.prompt && !ios && <Button variant="contained" startIcon={<InstallMobileOutlined />} onClick={install}>Install app</Button>}</DialogActions>
    </Dialog>
    <Snackbar open={!online} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} sx={{ bottom: 'max(16px, env(safe-area-inset-bottom)) !important' }}><Alert severity="warning" variant="filled" sx={{ fontSize: 12 }}>You're offline. Reconnect before saving changes.</Alert></Snackbar>
    <Snackbar open={online && Boolean(pwa.waiting) && !updateDismissed} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} sx={{ bottom: 'max(16px, env(safe-area-inset-bottom)) !important' }}>
      <Alert severity="info" onClose={() => setUpdateDismissed(true)} action={<Button variant="contained" size="small" onClick={() => { pwa.updating = true; pwa.waiting?.postMessage({ type: 'ACTIVATE_UPDATE' }); }} sx={{ bgcolor: '#C2410C', color: '#FFFFFF', whiteSpace: 'nowrap', '&:hover': { bgcolor: '#9A3412' } }}>Update now</Button>} sx={{ border: '1px solid #BAE6FD', fontSize: 12, width: '100%', minWidth: 0, flexWrap: { xs: 'wrap', sm: 'nowrap' }, '& .MuiAlert-message': { minWidth: 0 }, '& .MuiAlert-action': { ml: 'auto', pl: 1, alignItems: 'center', pb: .5 } }}>A new version is ready. Save your work before updating.</Alert>
    </Snackbar>
  </Context.Provider>;
}
