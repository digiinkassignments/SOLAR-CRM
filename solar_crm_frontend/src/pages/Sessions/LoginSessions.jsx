import SessionFilters from './SessionFilters';
import SessionTable from './SessionTable';
import React, { useEffect, useState, lazy, Suspense } from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  Tabs,
  Tab,
  Chip,
  TextField,
  MenuItem,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  CircularProgress,
  Pagination,
  Stack,
} from '@mui/material';
import DevicesOutlined from '@mui/icons-material/DevicesOutlined';
import MapOutlined from '@mui/icons-material/MapOutlined';
import LogoutOutlined from '@mui/icons-material/LogoutOutlined';
import RefreshOutlined from '@mui/icons-material/RefreshOutlined';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
const SessionMap = lazy(() => import('./SessionMap'));
const orange = '#C2410C';
const reason = {
  pending: 'Location request pending at sign-in',
  prompt: 'Location permission pending',
  error: 'Location capture error',
  denied: 'Location permission denied',
  unavailable: 'Location unavailable',
  timeout: 'Location request timed out',
  unsupported: 'Browser does not support geolocation',
  insecure: 'A secure connection is required',
  not_requested: 'Location not requested',
  legacy: 'Not captured on this older sign-in',
};
export const sessionTime = (value) =>
  value
    ? new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(value)) + ' IST'
    : 'Not recorded';
const hasLocation = (s) =>
  s.location?.status === 'recorded' &&
  Number.isFinite(s.location.latitude) &&
  Number.isFinite(s.location.longitude);
const coordinates = (s) =>
  s.location?.restricted ? 'Restricted' : hasLocation(s)
    ? `${s.location.latitude.toFixed(6)}, ${s.location.longitude.toFixed(6)}`
    : 'Not recorded';
function Detail({ label, children }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: '.75rem', fontWeight: 800, color: '#64748B', mb: 0.5 }}>
        {label}
      </Typography>
      <Typography component="div" sx={{ fontSize: '.84rem', overflowWrap: 'anywhere' }}>
        {children || 'Not recorded'}
      </Typography>
    </Box>
  );
}
export default function LoginSessions({ ownOnly = false, embedded = false }) {
  const { user, logout } = useAuth(),
    admin =
      !ownOnly &&
      (Number(user?.role_id) === 1 || user?.permissions?.includes('sessions.view_employees'));
  const [filters, setFilters] = useState({});
  const [scope, setScope] = useState('mine'),
    [search, setSearch] = useState(''),
    [status, setStatus] = useState(''),
    [page, setPage] = useState(1),
    [result, setResult] = useState({ data: [], total: 0 }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [selected, setSelected] = useState(null),
    [confirm, setConfirm] = useState(null),
    [busy, setBusy] = useState(false),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      api
        .get('/auth/sessions', {
          params: { ...filters, scope: admin ? scope : 'mine', search, status, page },
          signal: controller.signal,
        })
        .then((r) => {
          if (!Array.isArray(r.data?.data)) throw new Error('Invalid session response');
          if (alive) {
            setResult(r.data);
            setError('');
          }
        })
        .catch((e) => {
          if (alive && e.code !== 'ERR_CANCELED')
            setError(e.response?.data?.message || 'Unable to load sessions. Please retry.');
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [scope, search, status, page, refresh, admin, filters]);
  const revoke = async () => {
    setBusy(true);
    try {
      await api.post(
        confirm.all ? '/auth/sessions/revoke-all' : `/auth/sessions/${confirm.id}/revoke`
      );
      if (confirm.all || confirm.current) {
        logout();
        return;
      }
      setConfirm(null);
      setSelected(null);
      setRefresh((v) => v + 1);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to revoke session.');
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };
  const button = {
    border: '1px solid #CBD5E1',
    borderRadius: 2,
    textTransform: 'none',
    fontWeight: 700,
    minHeight: 38,
    color: '#475569',
    px: 1.5,
  };
  const card = {
    border: '1px solid #DFE5EF',
    borderRadius: 3,
    p: { xs: 2, md: 2.5 },
    boxShadow: 'none',
  };
  return (
    <Box
      sx={{
        p: embedded ? 0 : { xs: 2, md: 3 },
        color: '#0F172A',
        '& .MuiButton-root': { textTransform: 'none' },
      }}
    >
      <Paper sx={{ ...card, mb: 2 }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          sx={{ gap: 2, justifyContent: 'space-between' }}
        >
          <Box>
            <Stack direction="row" spacing={1} alignItems="center">
              <DevicesOutlined sx={{ color: orange }} />
              <Typography variant="h6" sx={{ fontWeight: 800 }}>
                {ownOnly ? 'My Sessions' : 'Login & Sessions'}
              </Typography>
            </Stack>
            <Typography sx={{ fontSize: '.82rem', color: '#64748B', mt: 0.75 }}>
              Review sign-ins, saved locations and device access. All times are in IST.
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button
              sx={button}
              startIcon={<RefreshOutlined />}
              onClick={() => setRefresh((v) => v + 1)}
              disabled={loading}
            >
              Refresh
            </Button>
            <Button
              sx={{ ...button, color: orange, borderColor: '#FDBA74' }}
              startIcon={<LogoutOutlined />}
              onClick={() => setConfirm({ all: true })}
            >
              Sign out all my sessions
            </Button>
          </Stack>
        </Stack>
      </Paper>
      {admin && (
        <Paper sx={{ ...card, p: 0, mb: 2 }}>
          <Tabs
            value={scope}
            onChange={(_, v) => {
              setScope(v);
              setPage(1);
            }}
            sx={{
              '& .Mui-selected': { color: `${orange} !important` },
              '& .MuiTabs-indicator': { bgcolor: orange },
            }}
          >
            <Tab value="mine" label="My Sessions" />
            <Tab value="employees" label="Employee Sessions" />
          </Tabs>
        </Paper>
      )}
      <Paper sx={{ ...card, mb: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1.5 }}>
          <TextField
            size="small"
            fullWidth
            label="Search sessions"
            placeholder="Name, browser or IP address"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <TextField
            select
            size="small"
            label="Status"
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            sx={{ minWidth: 170 }}
          >
            <MenuItem value="">All statuses</MenuItem>
            {['Active', 'Expired', 'Revoked', 'Signed out'].map((v) => (
              <MenuItem key={v} value={v}>
                {v}
              </MenuItem>
            ))}
          </TextField>
          <Button
            sx={button}
            onClick={() => {
              setFilters({});
              setSearch('');
              setStatus('');
              setPage(1);
            }}
          >
            Reset
          </Button>
        </Stack>
        <SessionFilters
          value={filters}
          onChange={(v) => {
            setFilters(v);
            setPage(1);
          }}
          options={result.options}
          employees={admin && scope === 'employees'}
        />
      </Paper>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', md: 'repeat(4,minmax(0,1fr))' },
          gap: 2,
          mb: 2,
        }}
      >
        {[
          ['Recorded sign-ins', 'total', '#0284C7'],
          ['Active sessions', 'active', '#059669'],
          ['Revoked sessions', 'revoked', '#C2410C'],
          ['Expired sessions', 'expired', '#7C3AED'],
        ].map(([title, key, color]) => (
          <Paper key={key} sx={{ ...card, p: 2, borderTop: `3px solid ${color}` }}>
            <Typography fontSize=".78rem" fontWeight={700}>
              {title}
            </Typography>
            <Typography fontWeight={800} sx={{ fontSize: 26, color, mt: 1 }}>
              {result.summary?.[key] ?? (key === 'total' ? result.total : 0)}
            </Typography>
          </Paper>
        ))}
      </Box>
      <Alert severity="info" sx={{ mb: 2, fontSize: '.8rem' }}>
        Locations are snapshots saved at sign-in, not live tracking. Browser accuracy can vary; a
        pin does not identify an exact building. Approximate locality data: GeoNames (CC BY 4.0).
      </Alert>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      <Typography sx={{ fontSize: '.8rem', color: '#64748B', mb: 1.5 }}>
        {result.total} sign-in records{scope === 'employees' ? ' · Current workspace only' : ''}
      </Typography>
      {loading ? (
        <Box sx={{ textAlign: 'center', py: 5 }}>
          <CircularProgress size={28} />
        </Box>
      ) : result.data.length === 0 ? (
        <Paper sx={{ ...card, textAlign: 'center', py: 5 }}>
          <DevicesOutlined sx={{ fontSize: 36, color: '#94A3B8' }} />
          <Typography sx={{ mt: 1, fontWeight: 700 }}>No sessions found</Typography>
          <Typography sx={{ fontSize: '.82rem', color: '#64748B', mt: 0.5 }}>
            Try changing your search or status filter.
          </Typography>
        </Paper>
      ) : (
        <>
          <SessionTable
            rows={result.data}
            time={sessionTime}
            onDetails={setSelected}
            onRevoke={setConfirm}
          />
          <Stack sx={{ gap: 1.5, display: { xs: 'flex', md: 'none' } }}>
            {result.data.map((s) => (
              <Paper key={s.id} sx={card}>
                <Stack
                  direction={{ xs: 'column', md: 'row' }}
                  sx={{ gap: 2, justifyContent: 'space-between' }}
                >
                  <Box>
                    <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                      <Box
                        sx={{
                          p: 1,
                          bgcolor: '#FFF7ED',
                          color: orange,
                          borderRadius: 2,
                          display: 'flex',
                        }}
                      >
                        <DevicesOutlined />
                      </Box>
                      <Typography sx={{ fontWeight: 800, fontSize: '.95rem' }}>
                        {scope === 'employees'
                          ? s.full_name || 'Former employee'
                          : s.device || 'Older sign-in'}
                      </Typography>
                      <Chip
                        size="small"
                        label={s.status}
                        sx={{
                          bgcolor: s.status === 'Active' ? '#ECFDF5' : '#F1F5F9',
                          color: s.status === 'Active' ? '#047857' : '#475569',
                          fontWeight: 700,
                        }}
                      />
                      {s.current && (
                        <Chip
                          size="small"
                          label="This session"
                          sx={{ bgcolor: '#EFF6FF', color: '#1D4ED8' }}
                        />
                      )}
                    </Stack>
                    <Typography sx={{ fontSize: '.78rem', color: '#64748B', mt: 1 }}>
                      {s.browser || 'Browser not recorded'}
                      {scope === 'employees'
                        ? ` · ${s.device || 'Device not recorded'} · ${s.role_name || 'Role unavailable'}`
                        : ''}
                    </Typography>
                  </Box>
                  <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
                    <Button sx={button} startIcon={<MapOutlined />} onClick={() => setSelected(s)}>
                      Details{hasLocation(s) ? ' & map' : ''}
                    </Button>
                    {s.status === 'Active' && s.can_revoke !== false && (
                      <Button
                        sx={{ ...button, color: orange, borderColor: '#FED7AA' }}
                        startIcon={<LogoutOutlined />}
                        onClick={() => setConfirm(s)}
                      >
                        Revoke
                      </Button>
                    )}
                  </Stack>
                </Stack>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: {
                      xs: '1fr',
                      sm: 'repeat(2,minmax(0,1fr))',
                      lg: 'repeat(4,minmax(0,1fr))',
                    },
                    gap: 2,
                    mt: 2,
                    pt: 2,
                    borderTop: '1px solid #EDF2F7',
                  }}
                >
                  <Detail label="Signed in">{sessionTime(s.signed_in_at)}</Detail>
                  <Detail label="Last active">{sessionTime(s.last_active_at)}</Detail>
                  <Detail label="IP address">{s.ip}</Detail>
                  <Detail label="Saved location">
                    {s.locality && <Box sx={{ mb: 0.5 }}>{s.locality}</Box>}
                    {coordinates(s)}
                    {!hasLocation(s) && (
                      <Typography sx={{ fontSize: '.74rem', mt: 0.5, color: '#64748B' }}>
                        {reason[s.location?.status] || 'Location unavailable'}
                      </Typography>
                    )}
                  </Detail>
                </Box>
              </Paper>
            ))}
          </Stack>
        </>
      )}
      {result.total > Number(result.limit || 20) && (
        <Pagination
          sx={{ mt: 2, display: 'flex', justifyContent: 'center' }}
          count={Math.ceil(result.total / Number(result.limit || 20))}
          page={page}
          onChange={(_, v) => setPage(v)}
        />
      )}
      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        maxWidth="md"
        fullWidth
        slotProps={{
          paper: { sx: { borderRadius: 3, m: 2, width: 'calc(100% - 32px)', maxHeight: '90dvh' } },
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, pr: 7 }}>
          Sign-in details
          <IconButton
            aria-label="Close session details"
            onClick={() => setSelected(null)}
            sx={{ position: 'absolute', right: 12, top: 12 }}
          >
            <CloseOutlined />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {selected && (
            <>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 2,
                  mb: 2.5,
                }}
              >
                {selected.full_name && <Detail label="User">{selected.full_name}</Detail>}
                <Detail label="Device">{selected.device}</Detail>
                <Detail label="Browser">{selected.browser}</Detail>
                <Detail label="Signed in">{sessionTime(selected.signed_in_at)}</Detail>
                <Detail label="Last active">{sessionTime(selected.last_active_at)}</Detail>
                <Detail label="Expiry">{sessionTime(selected.expires_at)}</Detail>
                <Detail label="Status">{selected.status}</Detail>
                {selected.ended_at && (
                  <Detail label="Signed out / revoked">{sessionTime(selected.ended_at)}</Detail>
                )}
                <Detail label="IP address">
                  {selected.ip}
                  {/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd)/.test(
                    selected.ip || ''
                  ) && (
                    <Typography fontSize=".72rem" color="text.secondary">
                      Local/private network address; does not identify a city.
                    </Typography>
                  )}
                </Detail>
                <Detail label="Approximate locality">{selected.locality}</Detail>
                <Detail label="Revocation reason">{selected.revocation_reason}</Detail>
                <Detail label="Branch">
                  {selected.branch_label ||
                    (selected.branch_id ? `Branch ${selected.branch_id}` : 'Not configured')}
                </Detail>
                <Detail label="Reported User-Agent">{selected.user_agent}</Detail>
                <Detail label="Coordinates">{coordinates(selected)}</Detail>
                {hasLocation(selected) && (
                  <>
                    <Detail label="Source">Browser geolocation</Detail>
                    <Detail label="Estimated accuracy">
                      ±{Math.round(selected.location.accuracy).toLocaleString('en-IN')} m
                    </Detail>
                    <Detail label="Location recorded">
                      {sessionTime(selected.location.captured_at)}
                    </Detail>
                  </>
                )}
              </Box>
              {hasLocation(selected) ? (
                <>
                  <Suspense
                    fallback={
                      <Box sx={{ height: 320, display: 'grid', placeItems: 'center' }}>
                        <CircularProgress />
                      </Box>
                    }
                  >
                    <SessionMap location={selected.location} />
                  </Suspense>
                  <Typography sx={{ mt: 1, fontSize: '.75rem', color: '#64748B' }}>
                    Drag to move the map; use + / − to zoom. The pin stays at the saved coordinates.
                    Map background requires an internet connection.
                  </Typography>
                </>
              ) : (
                <Alert severity="info">
                  Not recorded —{' '}
                  {selected.location?.restricted
                    ? 'Precise location access restricted'
                    : reason[selected.location?.status] || 'No coordinates saved'}
                  . No map is available for this sign-in.
                </Alert>
              )}
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button sx={button} onClick={() => setSelected(null)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={Boolean(confirm)}
        onClose={() => !busy && setConfirm(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 800 }}>
          {confirm?.all ? 'Sign out all your sessions?' : 'Revoke this session?'}
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: '.88rem' }}>
            {confirm?.all
              ? 'You will be signed out on every device, including this one.'
              : confirm?.current
                ? 'This is your current session. You will need to sign in again.'
                : 'This device will lose access on its next request. It will need to sign in again.'}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button sx={button} disabled={busy} onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            sx={{ bgcolor: orange, '&:hover': { bgcolor: '#9A3412' }, boxShadow: 'none' }}
            disabled={busy}
            onClick={revoke}
          >
            {busy ? 'Saving…' : 'Confirm sign out'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
