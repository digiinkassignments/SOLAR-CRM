import {compactLeadControls} from './compactLeadControls';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import api from '../../api/axios';
import { leadDate } from './LeadSummaryViews';

export default function LeadLifecycleTools({ selectedIds, leads, users, roleId, statuses, onSelectAll, onClear, onDone }) {
  const [mode, setMode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [status, setStatus] = useState('Contacted');
  const [revisitDate, setRevisitDate] = useState('');
  const [revisitTime, setRevisitTime] = useState('09:00');
  const [results, setResults] = useState(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archived, setArchived] = useState([]);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [archiveError, setArchiveError] = useState('');
  const [target, setTarget] = useState(null);
  const [plan, setPlan] = useState(null);
  const [confirmation, setConfirmation] = useState('');
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditRows, setAuditRows] = useState([]);
  const manager = [1, 2].includes(Number(roleId));
  const superAdmin = Number(roleId) === 1;
  const allSelected = leads.length > 0 && leads.every(row => selectedIds.includes(row.id));
  useEffect(() => {
    if (!archiveOpen) return;
    let active = true;
    setArchiveLoading(true); setArchiveError('');
    api.get('/leads/archived', { params: { search, page } }).then(response => {
      if (active) { setArchived(response.data.data); setTotal(response.data.total); }
    }).catch(error => { if (active) setArchiveError(error.response?.data?.message || 'Could not load archived leads.'); })
      .finally(() => { if (active) setArchiveLoading(false); });
    return () => { active = false; };
  }, [archiveOpen, search, page, refresh]);
  function openBulk(action) { setMode(action); setReason(''); setError(''); setResults(null); setAssignedTo(''); setRevisitDate(''); }
  async function bulk(action = mode) {
    setBusy(true); setError('');
    try {
      if (action === 'export') {
        const response = await api.post('/leads/bulk-actions', { ids: selectedIds, action }, { responseType: 'blob' });
        const url = URL.createObjectURL(response.data);
        const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'selected-leads.csv'; anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        const response = await api.post('/leads/bulk-actions', { ids: selectedIds, action, reason, remark: reason, assigned_to: Number(assignedTo), status, revisit_date: revisitDate, revisit_time: revisitTime });
        setResults(response.data.data);
        onDone(response.data.data.filter(row => row.success).map(row => row.id));
      }
    } catch (error) {
      let data = error.response?.data;
      if (data instanceof Blob) { try { data = JSON.parse(await data.text()); } catch {} }
      setError(data?.message || 'Could not complete the bulk action.');
    } finally { setBusy(false); }
  }
  async function choose(row, action) {
    setTarget({ ...row, action }); setPlan(null); setConfirmation(''); setError('');
    if (action === 'purge') {
      setBusy(true);
      try { const response = await api.get(`/leads/${row.id}/delete-preview`); setPlan(response.data.data); }
      catch (error) { setError(error.response?.data?.message || 'Could not load deletion preview.'); }
      finally { setBusy(false); }
    }
  }
  async function lifecycle() {
    setBusy(true); setError('');
    try {
      if (target.action === 'restore') await api.post(`/leads/${target.id}/restore`);
      else await api.delete(`/leads/${target.id}/permanent`, { data: { confirmation } });
      setTarget(null); setRefresh(value => value + 1); onDone([]);
    } catch (error) { setError(error.response?.data?.message || 'Could not complete this action.'); }
    finally { setBusy(false); }
  }
  async function showAudit() {
    setAuditOpen(true); setBusy(true); setError('');
    try { setAuditRows((await api.get('/leads/lifecycle-audit')).data.data); }
    catch (error) { setError(error.response?.data?.message || 'Could not load audit.'); }
    finally { setBusy(false); }
  }
  return <>
    <Paper variant="outlined" sx={{ ...compactLeadControls,p:1,mb:2,borderRadius:2,boxShadow:'none','& .MuiTypography-root':{fontSize:12},'& .MuiCheckbox-root':{p:.5} }}>
      <Stack direction="row" alignItems="center" useFlexGap flexWrap="wrap" spacing={1}>
        <Checkbox checked={allSelected} indeterminate={!allSelected && selectedIds.length > 0} onChange={() => allSelected ? onClear() : onSelectAll()} inputProps={{ 'aria-label': 'Select leads on this page' }} />
        <Typography fontWeight={700}>{selectedIds.length ? `${selectedIds.length} selected (max 100 per batch)` : 'Select leads for bulk actions'}</Typography>
        {selectedIds.length > 0 && <><Button onClick={onClear} disabled={busy}>Clear</Button>
          {manager && <Button variant="outlined" disabled={busy} onClick={() => openBulk('assign')}>Assign</Button>}
          <Button variant="outlined" disabled={busy} onClick={() => openBulk('status')}>Change status</Button>
          {superAdmin && <Button variant="outlined" disabled={busy} onClick={() => bulk('export')}>Export selected CSV</Button>}
          {superAdmin && <Button color="error" variant="outlined" disabled={busy} onClick={() => openBulk('delete')}>Delete selected</Button>}
        </>}
      </Stack>
      {error && !mode && !target && !auditOpen && <Alert severity="error">{error}</Alert>}
    </Paper>
    <Dialog open={Boolean(mode)} onClose={() => !busy && setMode('')} fullWidth maxWidth="sm">
      <DialogTitle>Bulk {mode === 'assign' ? 'assignment' : mode === 'delete' ? 'deletion' : 'status change'} ? {selectedIds.length} selected</DialogTitle>
      <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
        <Alert severity="info">Maximum 100 leads per batch. Each lead is validated separately. Failed leads stay unchanged; review their result below.</Alert>
        {error && <Alert severity="error">{error}</Alert>}
        {!results && <>
          {mode === 'delete' ? <Alert severity="error">Selected leads and their stored history will be permanently deleted where no linked business records block deletion.</Alert> : mode === 'assign' ? <TextField select required label="Assign to" value={assignedTo} onChange={event => setAssignedTo(event.target.value)}>{users.filter(user => Number(user.role_id) === 3).map(user => <MenuItem key={user.id} value={user.id}>{user.full_name}</MenuItem>)}</TextField>
            : <TextField select required label="Status" value={status} onChange={event => setStatus(event.target.value)}>{statuses.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>}
          {mode !== 'delete' && <TextField label="Reason (optional)" multiline minRows={3} value={reason} onChange={event => setReason(event.target.value)} inputProps={{ maxLength: 4000 }} />}
          {mode === 'status' && status === 'On Hold' && <Stack spacing={2} direction={{ xs: 'column', sm: 'row' }}>
            <TextField required type="date" label="Revisit date (IST)" InputLabelProps={{ shrink: true }} value={revisitDate} onChange={event => setRevisitDate(event.target.value)} />
            <TextField required type="time" label="Revisit time (IST)" InputLabelProps={{ shrink: true }} value={revisitTime} onChange={event => setRevisitTime(event.target.value)} />
          </Stack>}
        </>}
        {results && <><Alert severity={results.some(row => !row.success) ? 'warning' : 'success'}>{results.filter(row => row.success).length} succeeded ? {results.filter(row => !row.success).length} failed</Alert>
          {results.map(row => <Alert key={row.id} severity={row.success ? 'success' : 'error'}>Lead {row.id}: {row.message}{row.code === 'STATUS_CONTRADICTION' && ' Open this lead individually to review the conflicting discussion.'}</Alert>)}
        </>}
      </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={() => setMode('')}>Close</Button>
        {!results && <Button variant="contained" color={mode === 'delete' ? 'error' : 'primary'} disabled={busy || selectedIds.length > 100 || (mode === 'assign' && !assignedTo) || (mode === 'status' && status === 'On Hold' && (!revisitDate || !revisitTime))} onClick={() => bulk()}>{busy ? 'Processing...' : mode === 'delete' ? 'Delete selected' : 'Apply to selection'}</Button>}
      </DialogActions>
    </Dialog>
    <Dialog open={archiveOpen} onClose={() => !busy && setArchiveOpen(false)} fullWidth maxWidth="md">
      <DialogTitle>Archived leads</DialogTitle><DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>Archived leads keep their history and can be restored. Permanent deletion is restricted to Super Admin and requires the exact lead ID.</Typography>
        <TextField fullWidth size="small" label="Search name or lead ID" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} sx={{ mb: 2 }} />
        {archiveError && <Alert severity="error">{archiveError}</Alert>}
        {archiveLoading ? <Typography>Loading...</Typography> : !archived.length ? <Typography>No archived leads found.</Typography> : archived.map(row => <Paper key={row.id} variant="outlined" sx={{ p: 2, mb: 1.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1}>
            <Box><Typography fontWeight={700}>{row.customer_name} ? {row.lead_code || row.id}</Typography><Typography variant="body2">{row.status} ? {row.assigned_to_name || 'Unassigned'}</Typography><Typography variant="caption">Archived: {row.archived_at ? leadDate(row.archived_at) : 'Legacy archive; date unavailable'}</Typography></Box>
            <Stack direction="row" spacing={1}><Button disabled={busy} onClick={() => choose(row, 'restore')}>Restore</Button>{superAdmin && <Button disabled={busy} color="error" onClick={() => choose(row, 'purge')}>Permanently delete</Button>}</Stack>
          </Stack>
        </Paper>)}
        <Stack direction="row" justifyContent="space-between"><Button disabled={page === 1 || archiveLoading} onClick={() => setPage(value => value - 1)}>Previous</Button><Typography>Page {page} ? {total} archived</Typography><Button disabled={page * 25 >= total || archiveLoading} onClick={() => setPage(value => value + 1)}>Next</Button></Stack>
      </DialogContent><DialogActions><Button onClick={() => setArchiveOpen(false)} disabled={busy}>Close</Button></DialogActions>
    </Dialog>
    <Dialog open={Boolean(target)} onClose={() => !busy && setTarget(null)} fullWidth maxWidth="sm">
      <DialogTitle>{target?.action === 'restore' ? 'Restore lead?' : 'Permanently delete archived lead?'}</DialogTitle>
      <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <Typography>{target?.customer_name} ? {target?.lead_code || target?.id}</Typography>
        {target?.action === 'restore' ? <Typography>The lead and its existing history will return to the active workspace.</Typography> : <>
          {busy && !plan && <Typography>Loading deletion preview...</Typography>}
          {plan && <><Typography>Lead history to delete:</Typography>{Object.entries(plan.counts).map(([table, count]) => <Typography key={table} variant="body2">{table.replaceAll('_', ' ')}: {count}</Typography>)}
            {!Object.keys(plan.counts).length && <Typography variant="body2">No dependent lead history.</Typography>}
            {plan.blockers.length > 0 ? <Alert severity="warning">Linked business, survey or document records require this lead. It will remain archived. Resolve those records in their own workspace before permanent deletion.</Alert>
              : <><Alert severity="error">This permanently deletes the lead and its history. It cannot be undone. A minimal audit record is retained.</Alert><TextField label={`Type ${plan.confirmation} to confirm`} value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off" /></>}
          </>}
        </>}
      </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={() => setTarget(null)}>Cancel</Button><Button variant="contained" color={target?.action === 'restore' ? 'primary' : 'error'} disabled={busy || (target?.action !== 'restore' && (!plan?.can_delete || confirmation.trim() !== plan?.confirmation))} onClick={lifecycle}>{target?.action === 'restore' ? 'Restore lead' : 'Permanently delete'}</Button></DialogActions>
    </Dialog>
    <Dialog open={auditOpen} onClose={() => !busy && setAuditOpen(false)} fullWidth maxWidth="md"><DialogTitle>Lead lifecycle audit ? Latest 100 events</DialogTitle><DialogContent>
      {error && <Alert severity="error">{error}</Alert>}{busy ? <Typography>Loading...</Typography> : auditRows.map(row => <Paper key={row.id} variant="outlined" sx={{ p: 1.5, mb: 1 }}><Typography>Lead {row.lead_id} ? {row.action.replaceAll('_', ' ')} ? User {row.actor_id}</Typography><Typography variant="caption">{leadDate(row.created_at)}</Typography></Paper>)}
      {!busy && !auditRows.length && <Typography>No lifecycle events recorded yet.</Typography>}
    </DialogContent><DialogActions><Button disabled={busy} onClick={() => setAuditOpen(false)}>Close</Button></DialogActions></Dialog>
  </>;
}
