import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Pagination,
  Paper,
  Stack,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import RefreshOutlined from '@mui/icons-material/RefreshOutlined';
import DownloadOutlined from '@mui/icons-material/DownloadOutlined';
import FilterAltOutlined from '@mui/icons-material/FilterAltOutlined';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutline from '@mui/icons-material/ErrorOutlined';
import PeopleOutline from '@mui/icons-material/PeopleOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
const orange = '#C2410C',
  border = '#E2E8F0';
const empty = {
  search: '',
  module: '',
  outcome: '',
  actor: '',
  operation: '',
  from: '',
  to: '',
  limit: 20,
};
const time = (v) =>
  v
    ? new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(Number(v))) + ' IST'
    : 'Not recorded';
const title = (s) =>
  String(s || '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
const tone = (s) =>
  s === 'Success'
    ? { color: '#047857', bg: '#ECFDF5' }
    : s === 'Failed'
      ? { color: '#BE123C', bg: '#FFF1F2' }
      : { color: '#B45309', bg: '#FFFBEB' };
const printable = (v) =>
  v == null ? '—' : typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v);
function JsonFields({ value }) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))' },
        gap: 1,
      }}
    >
      {Object.entries(value || {}).map(([key, v]) => (
        <Box key={key} sx={{ minWidth: 0, p: 1.25, border: '1px solid ' + border, borderRadius: 2 }}>
          <Typography variant="caption" color="text.secondary">
            {title(key)}
          </Typography>
          <Typography
            component="pre"
            sx={{
              m: 0,
              fontFamily: 'inherit',
              fontSize: 13,
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
            }}
          >
            {printable(v)}
          </Typography>
        </Box>
      ))}
      {!Object.keys(value || {}).length && (
        <Typography color="text.secondary" variant="body2">
          No fields captured for this event.
        </Typography>
      )}
    </Box>
  );
}
export default function AuditActivity() {
  const { user } = useAuth(),
    [filters, setFilters] = useState(empty),
    [query, setQuery] = useState(empty),
    [page, setPage] = useState(1),
    [scope, setScope] = useState('records'),
    [coverage, setCoverage] = useState(null),
    [data, setData] = useState(null),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(''),
    [refresh, setRefresh] = useState(0),
    [detail, setDetail] = useState(null),
    [detailBusy, setDetailBusy] = useState(false),
    [exporting, setExporting] = useState(false);
  const seq = useRef(0),
    detailSeq = useRef(0);
  const admin = Number(user?.role_id) === 1;
  const endpoint = scope === 'records' ? '/audit/records' : '/audit';
  useEffect(() => {
    if (!admin) return;
    let live = true;
    api
      .get('/audit/coverage')
      .then((r) => {
        if (live && typeof r.data.covered === 'number') setCoverage(r.data);
      })
      .catch(() => {
        if (live) setCoverage({ unavailable: true });
      });
    return () => {
      live = false;
    };
  }, [admin, refresh]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(filters);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [filters]);
  useEffect(() => {
    if (!admin) {
      setBusy(false);
      return;
    }
    const n = ++seq.current;
    setBusy(true);
    setError('');
    api
      .get(endpoint, { params: { ...query, page } })
      .then((r) => {
        if (seq.current === n) setData(r.data);
      })
      .catch((e) => {
        if (seq.current === n)
          setError(e.response?.data?.message || 'Audit records could not load. Please retry.');
      })
      .finally(() => {
        if (seq.current === n) setBusy(false);
      });
  }, [admin, query, page, refresh, endpoint]);
  const set = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const close = () => {
    detailSeq.current++;
    setDetail(null);
    setDetailBusy(false);
  };
  async function open(id) {
    const n = ++detailSeq.current;
    setDetail({ id });
    setDetailBusy(true);
    try {
      const r = await api.get(endpoint + '/' + id);
      if (detailSeq.current === n) setDetail(r.data.event);
    } catch (e) {
      if (detailSeq.current === n)
        setDetail({ id, error: e.response?.data?.message || 'Unable to load this event.' });
    } finally {
      if (detailSeq.current === n) setDetailBusy(false);
    }
  }
  async function download() {
    setExporting(true);
    try {
      const r = await api.get(endpoint + '/export', { params: query, responseType: 'blob' });
      const url = URL.createObjectURL(r.data),
        a = document.createElement('a');
      a.href = url;
      a.download = 'audit-activity.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      let message = 'Export failed. Please narrow the date range and retry.';
      try {
        message = JSON.parse(await e.response.data.text()).message || message;
      } catch {}
      setError(message);
    } finally {
      setExporting(false);
    }
  }
  if (!admin)
    return <Alert severity="error">Audit activity is available to company admins only.</Alert>;
  const summary = data?.summary || {},
    rows = data?.rows || [];
  return (
    <Box
      sx={{
        p: { xs: 1.5, md: 3 },
        bgcolor: '#F5F7FB',
        minHeight: '100%',
        color: '#111827',
        '& .MuiButton-root': {
          textTransform: 'none',
          fontWeight: 700,
          borderRadius: 2,
          minHeight: 40,
        },
        '& .MuiButton-outlined': { borderColor: border, color: '#475569' },
        '& .MuiOutlinedInput-root': { borderRadius: 2, bgcolor: '#fff' },
        '& .MuiOutlinedInput-notchedOutline': { borderColor: border },
      }}
    >
      <Paper
        elevation={0}
        sx={{ p: { xs: 2, md: 2.5 }, border: '1px solid ' + border, borderRadius: 3, mb: 2 }}
      >
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          sx={{ justifyContent: 'space-between', gap: 2 }}
        >
          <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
            <Box
              sx={{ p: 1.3, bgcolor: '#FFF1E8', borderRadius: 2, color: orange, display: 'flex' }}
            >
              <HistoryOutlined />
            </Box>
            <Box>
              <Typography variant="overline" sx={{ color: orange, fontSize: 10, letterSpacing: 1 }}>
                SECURITY & GOVERNANCE · ADMIN ONLY
              </Typography>
              <Typography component="h1" sx={{ fontSize: { xs: 21, md: 25 }, fontWeight: 800 }}>
                Audit activity
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Review who did what, when, and which record changed.
              </Typography>
            </Box>
          </Stack>
          <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button
              variant="outlined"
              startIcon={<RefreshOutlined />}
              onClick={() => setRefresh((x) => x + 1)}
              disabled={busy}
            >
              Refresh
            </Button>
            <Button
              variant="contained"
              disableElevation
              startIcon={
                exporting ? <CircularProgress size={16} color="inherit" /> : <DownloadOutlined />
              }
              onClick={download}
              disabled={exporting || busy}
              sx={{ bgcolor: orange, '&:hover': { bgcolor: '#9A3412' } }}
            >
              Export CSV
            </Button>
          </Stack>
        </Stack>
      </Paper>
      <Paper
        elevation={0}
        sx={{ border: '1px solid ' + border, borderRadius: 3, mb: 2, overflow: 'hidden' }}
      >
        <Tabs
          value={scope}
          onChange={(_, v) => {
            close();
            setScope(v);
            setFilters({ ...empty });
            setPage(1);
            setData(null);
          }}
          variant="scrollable"
          allowScrollButtonsMobile
          sx={{
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 700 },
            '& .Mui-selected': { color: orange + '!important' },
            '& .MuiTabs-indicator': { bgcolor: orange },
          }}
        >
          <Tab value="records" label="Record & field changes" />
          <Tab value="requests" label="Actions & security attempts" />
        </Tabs>
      </Paper>
      {coverage && (
        <Alert
          severity={
            coverage.unavailable
              ? 'error'
              : coverage.covered === coverage.total
                ? 'success'
                : 'warning'
          }
          sx={{ mb: 2, borderRadius: 2 }}
        >
          {coverage.unavailable ? (
            'Coverage status could not load. Please retry.'
          ) : (
            <>
              {coverage.covered} / {coverage.total} tenant tables covered for row changes.
              {!!coverage.gaps?.length &&
                ' Coverage gaps: ' + coverage.gaps.map((g) => g.table).join(', ')}
              <Typography component="p" sx={{ fontSize: 12, mt: 0.5 }}>
                Insert, update, delete, bulk and background database changes appear here.
                Credentials stay redacted.
              </Typography>
            </>
          )}
        </Alert>
      )}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', md: 'repeat(4,minmax(0,1fr))' },
          gap: 1.5,
          mb: 2,
        }}
      >
        {[
          [
            scope === 'records' ? 'Record changes' : 'Recorded actions',
            summary.total,
            HistoryOutlined,
            '#0369A1',
            '#F0F9FF',
          ],
          [
            scope === 'records' ? 'Committed changes' : 'Successful',
            summary.successful,
            CheckCircleOutline,
            '#047857',
            '#ECFDF5',
          ],
          [
            scope === 'records' ? 'Affected tables' : 'Failed attempts',
            scope === 'records' ? summary.resources : summary.failed,
            ErrorOutline,
            '#BE123C',
            '#FFF1F2',
          ],
          ['People involved', summary.actors, PeopleOutline, '#7C3AED', '#F5F3FF'],
        ].map(([label, value, Icon, color, bg]) => (
          <Paper
            elevation={0}
            key={label}
            sx={{
              border: '1px solid ' + border,
              borderRadius: 3,
              p: 2,
              display: 'flex',
              gap: 1,
              justifyContent: 'space-between',
            }}
          >
            <Box>
              <Typography sx={{ fontSize: 12, color: '#64748B', mb: 1 }}>{label}</Typography>
              <Typography sx={{ fontSize: 25, fontWeight: 800, color }}>
                {busy ? '…' : Number(value || 0).toLocaleString('en-IN')}
              </Typography>
            </Box>
            <Box sx={{ bgcolor: bg, color, p: 1, borderRadius: 2, height: 40, display: 'flex' }}>
              <Icon fontSize="small" />
            </Box>
          </Paper>
        ))}
      </Box>
      <Paper elevation={0} sx={{ p: 2, border: '1px solid ' + border, borderRadius: 3, mb: 2 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mb: 2 }}>
          <FilterAltOutlined sx={{ color: orange, fontSize: 20 }} />
          <Typography sx={{ fontWeight: 700, fontSize: 14 }}>Search & filters</Typography>
          <Button
            size="small"
            variant="outlined"
            sx={{ ml: 'auto' }}
            onClick={() => setFilters({ ...empty })}
          >
            Reset filters
          </Button>
        </Stack>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2,minmax(0,1fr))',
              lg: '2fr repeat(3,minmax(0,1fr))',
            },
            gap: 1.5,
          }}
        >
          <TextField
            size="small"
            label="Search all records"
            placeholder="Actor, action, record or request reference"
            value={filters.search}
            onChange={(e) => set('search', e.target.value)}
          />
          <TextField
            select
            size="small"
            InputLabelProps={{ shrink: true }}
            label="Module"
            value={filters.module || '__all'}
            onChange={(e) => set('module', e.target.value === '__all' ? '' : e.target.value)}
          >
            <MenuItem value="__all">All modules</MenuItem>
            {(data?.modules || []).map((v) => (
              <MenuItem value={v} key={v}>
                {title(v)}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            InputLabelProps={{ shrink: true }}
            label={scope === 'records' ? 'Operation' : 'Result'}
            value={(scope === 'records' ? filters.operation : filters.outcome) || '__all'}
            onChange={(e) =>
              set(
                scope === 'records' ? 'operation' : 'outcome',
                e.target.value === '__all' ? '' : e.target.value
              )
            }
          >
            <MenuItem value="__all">All results</MenuItem>
            {(scope === 'records'
              ? ['INSERT', 'UPDATE', 'DELETE', 'CASCADE DELETE', 'CASCADE SET NULL']
              : ['Success', 'Failed', 'Pending', 'Interrupted']
            ).map((v) => (
              <MenuItem value={v} key={v}>
                {v}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            InputLabelProps={{ shrink: true }}
            label="Employee"
            value={filters.actor || '__all'}
            onChange={(e) => set('actor', e.target.value === '__all' ? '' : e.target.value)}
          >
            <MenuItem value="__all">All employees</MenuItem>
            {(data?.actors || []).map((v) => (
              <MenuItem value={v.id} key={v.id}>
                {v.name} · #{v.id}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            type="date"
            label="From date · IST"
            InputLabelProps={{ shrink: true }}
            value={filters.from}
            onChange={(e) => set('from', e.target.value)}
          />
          <TextField
            size="small"
            type="date"
            label="To date · IST"
            InputLabelProps={{ shrink: true }}
            value={filters.to}
            onChange={(e) => set('to', e.target.value)}
          />
          <TextField
            select
            size="small"
            label="Rows per page"
            value={filters.limit}
            onChange={(e) => set('limit', e.target.value)}
          >
            {[10, 20, 50, 100].map((v) => (
              <MenuItem value={v} key={v}>
                {v} rows
              </MenuItem>
            ))}
          </TextField>
        </Box>
      </Paper>
      <Alert severity="info" sx={{ mb: 2, borderRadius: 2, fontSize: 12 }}>
        {scope === 'records'
          ? 'Committed database changes from row-audit activation, including related child records and bulk operations. Rolled-back changes are excluded. Passwords, credentials and structured payload values are redacted; changed field names remain visible.'
          : 'Action requests, security attempts and delivery events. A request may change several records: see Record & field changes for their individual changes.'}{' '}
        Older missing history is not reconstructed.
      </Alert>
      {!!error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {!!Number(summary.pending) && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {summary.pending} pending or interrupted request(s). A pending entry does not confirm
          whether the business change completed.
        </Alert>
      )}
      <Paper
        elevation={0}
        sx={{ border: '1px solid ' + border, borderRadius: 3, overflow: 'hidden' }}
      >
        <Box
          sx={{
            px: 2,
            py: 1.5,
            borderBottom: '1px solid ' + border,
            display: 'flex',
            gap: 1,
            alignItems: 'center',
          }}
        >
          <Typography sx={{ fontWeight: 700 }}>Activity ledger</Typography>
          <Chip
            size="small"
            label={`${Number(data?.total || 0).toLocaleString('en-IN')} matching`}
            sx={{ bgcolor: '#FFF1E8', color: orange }}
          />
          {busy && <CircularProgress size={18} sx={{ ml: 'auto', color: orange }} />}
        </Box>
        <TableContainer sx={{ display: { xs: 'none', md: 'block' }, overflowX: 'auto' }}>
          <Table
            size="small"
            sx={{
              minWidth: 1125,
              tableLayout: 'fixed',
              '& td': { px: 1.5, py: 1.25, verticalAlign: 'middle', borderColor: '#EEF2F6', overflowWrap: 'anywhere', lineHeight: 1.45 },
              '& th': {
                bgcolor: '#F8FAFC',
                fontSize: 11,
                color: '#64748B',
                fontWeight: 800,
                py: 1.25,
                px: 1.5,
                whiteSpace: 'nowrap',
              },
            }}
          >
            <colgroup>
              {[300, 170, 105, 210, 190, 150].map((width, i) => <col key={i} style={{ width }} />)}
            </colgroup>
            <TableHead>
              <TableRow>
                {[
                  'ACTIVITY / RESOURCE',
                  'ACTOR',
                  'RESULT',
                  'TIME · IST',
                  'REQUEST REFERENCE',
                  '',
                ].map((x, i) => (
                  <TableCell key={i}>{x}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} hover>
                  <TableCell>
                    <Typography sx={{ fontSize: 12.5, lineHeight: 1.45, fontWeight: 700, overflowWrap: 'anywhere' }}>
                      {r.action}
                    </Typography>
                    <Typography component="div" variant="caption" color="text.secondary" sx={{ mt: .5 }}>
                      {title(r.module)}
                    </Typography>
                    {r.resource_id && <Typography component="div" variant="caption" title={String(r.resource_id)}
                      sx={{ mt: .5, color: '#64748B', fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      Record #{r.resource_id}
                    </Typography>}
                  </TableCell>
                  <TableCell>
                    <Typography sx={{ fontSize: 12, lineHeight: 1.45 }}>
                      {r.actor_name || 'Not identified'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {r.actor_id ? 'User #' + r.actor_id : 'No verified actor'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={r.outcome}
                      sx={{
                        color: tone(r.outcome).color,
                        bgcolor: tone(r.outcome).bg,
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    />
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                    {time(r.occurred_ms)}
                  </TableCell>
                  <TableCell
                    sx={{
                      fontSize: 11,
                      fontFamily: 'monospace',
                      maxWidth: 170,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {r.request_id || 'Database / background'}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap', overflowWrap: 'normal', textAlign: 'right' }}>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<VisibilityOutlined />}
                      onClick={() => open(r.id)}
                      sx={{ width: 108, minWidth: 108, minHeight: 36, px: 1.5, py: .75, fontSize: 12, lineHeight: 1.4, whiteSpace: 'nowrap', overflowWrap: 'normal', flexShrink: 0,
                        '& .MuiButton-startIcon': { flexShrink: 0, mr: .75 } }}
                    >
                      Details
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Box sx={{ display: { xs: 'block', md: 'none' } }}>
          {rows.map((r) => (
            <Box key={r.id} sx={{ p: 2, borderBottom: '1px solid ' + border }}>
              <Stack direction="row" sx={{ gap: 1, alignItems: 'center', mb: 1 }}>
                <Chip
                  size="small"
                  label={title(r.module)}
                  sx={{ bgcolor: '#FFF1E8', color: orange }}
                />
                <Chip
                  size="small"
                  label={r.outcome}
                  sx={{ ml: 'auto', color: tone(r.outcome).color, bgcolor: tone(r.outcome).bg }}
                />
              </Stack>
              <Typography sx={{ fontSize: 13, fontWeight: 700, overflowWrap: 'anywhere' }}>
                {r.action}
              </Typography>
              <Typography color="text.secondary" sx={{ fontSize: 12, mt: 1, overflowWrap: 'anywhere' }}>
                {r.actor_name || 'Not identified'} ·{' '}
                {r.resource_id ? 'Record #' + r.resource_id : 'No record reference'}
              </Typography>
              <Stack direction="row" sx={{ alignItems: 'center', mt: 1, gap: 1 }}>
                <Typography sx={{ fontSize: 11 }}>{time(r.occurred_ms)}</Typography>
                <Button
                  size="small"
                  variant="outlined"
                  sx={{ ml: 'auto' }}
                  onClick={() => open(r.id)}
                >
                  Details
                </Button>
              </Stack>
            </Box>
          ))}
        </Box>
        {!busy && !rows.length && (
          <Box sx={{ py: 6, textAlign: 'center' }}>
            <HistoryOutlined sx={{ fontSize: 36, color: '#CBD5E1' }} />
            <Typography sx={{ fontWeight: 700, mt: 1 }}>No audit actions found</Typography>
            <Typography variant="body2" color="text.secondary">
              Try different filters. New actions appear after audit activation.
            </Typography>
          </Box>
        )}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}

          sx={{
            gap: 1.5,
            alignItems: 'center',
            justifyContent: 'space-between',
            p: 2,
            borderTop: '1px solid ' + border,
          }}
        >
          <Typography variant="caption" color="text.secondary">
            Newest actions first · All times IST
          </Typography>
          <Pagination
            size="small"
            page={page}
            count={Math.max(1, Math.ceil((data?.total || 0) / (data?.limit || 20)))}
            onChange={(_, v) => setPage(v)}
            disabled={busy}
            sx={{ '& .Mui-selected': { bgcolor: '#FFF1E8!important', color: orange } }}
          />
        </Stack>
      </Paper>
      <Dialog
        open={!!detail}
        onClose={close}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: { borderRadius: 3, m: 2, width: 'calc(100% - 32px)', maxHeight: '85vh' },
        }}
      >
        <DialogTitle
          sx={{
            borderBottom: '1px solid ' + border,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            fontSize: 19,
            fontWeight: 800,
          }}
        >
          <HistoryOutlined sx={{ color: orange }} />
          Audit event #{detail?.id}
          <IconButton
            aria-label="Close details"
            onClick={close}
            sx={{ ml: 'auto', border: '1px solid ' + border, borderRadius: 2 }}
          >
            <CloseOutlined />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ p: { xs: 2, sm: 3 } }}>
          {detailBusy ? (
            <Box sx={{ p: 5, textAlign: 'center' }}>
              <CircularProgress sx={{ color: orange }} />
            </Box>
          ) : detail?.error ? (
            <Alert severity="error">{detail.error}</Alert>
          ) : (
            detail?.details && (
              <>
                <Stack direction="row" sx={{ gap: 1, my: 2, flexWrap: 'wrap' }}>
                  <Chip
                    label={detail.outcome}
                    size="small"
                    sx={{ color: tone(detail.outcome).color, bgcolor: tone(detail.outcome).bg }}
                  />
                  <Chip
                    label={
                      detail.row_change ? 'Committed database change' : 'HTTP ' + detail.http_status
                    }
                    size="small"
                    variant="outlined"
                  />
                </Stack>
                <JsonFields
                  value={{
                    activity: detail.action,
                    actor: detail.actor_name,
                    user_id: detail.actor_id,
                    role: detail.actor_role,
                    module: detail.module,
                    resource: detail.resource_id,
                    time: time(detail.occurred_ms),
                    completed: time(detail.completed_ms),
                    request_reference: detail.request_id,
                    ip: detail.ip_address,
                    browser: detail.user_agent,
                    duration: detail.duration_ms + ' ms',
                  }}
                />
                <Typography sx={{ fontWeight: 800, mt: 3, mb: 1.5 }}>Field changes</Typography>
                {detail.details.changes?.length ? (
                  <TableContainer sx={{ border: '1px solid ' + border, borderRadius: 2 }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          {['Field', 'Before', 'After'].map((v) => (
                            <TableCell key={v}>{v}</TableCell>
                          ))}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {detail.details.changes.map((c) => (
                          <TableRow key={c.field}>
                            <TableCell sx={{ fontSize: 12 }}>{title(c.field)}</TableCell>
                            <TableCell
                              sx={{
                                fontSize: 12,
                                overflowWrap: 'anywhere',
                                maxWidth: 220,
                                whiteSpace: 'pre-wrap',
                                color: '#9F1239',
                              }}
                            >
                              {printable(c.before)}
                            </TableCell>
                            <TableCell
                              sx={{
                                fontSize: 12,
                                overflowWrap: 'anywhere',
                                maxWidth: 220,
                                whiteSpace: 'pre-wrap',
                                color: '#047857',
                              }}
                            >
                              {printable(c.after)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                ) : (
                  <Alert severity="info">
                    No field comparison was captured. Check the submitted fields and action result
                    below.
                  </Alert>
                )}
                <Typography sx={{ fontWeight: 800, mt: 3, mb: 1.5 }}>
                  {detail.row_change ? 'Record reference' : 'Submitted fields'}
                </Typography>
                <JsonFields value={detail.details.submitted} />
                {detail.row_change && detail.details.request_fields && (
                  <>
                    <Typography sx={{ fontWeight: 800, mt: 3, mb: 1.5 }}>
                      Related request fields
                    </Typography>
                    <JsonFields value={detail.details.request_fields} />
                  </>
                )}
                {detail.details.files && (
                  <>
                    <Typography sx={{ fontWeight: 800, mt: 3, mb: 1.5 }}>
                      Attachment metadata
                    </Typography>
                    <JsonFields value={detail.details.files} />
                  </>
                )}
                <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>
                  {detail.details.capture}
                </Typography>
              </>
            )
          )}
        </DialogContent>
        <DialogActions sx={{ p: 2, borderTop: '1px solid ' + border }}>
          <Button
            variant="outlined"
            onClick={close}
            sx={{ borderColor: border, color: '#475569', textTransform: 'none' }}
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
