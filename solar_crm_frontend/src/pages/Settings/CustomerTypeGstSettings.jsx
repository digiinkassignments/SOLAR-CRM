import EditOutlined from '@mui/icons-material/EditOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import api from '../../api/axios';

const date = value => value ? new Date(/[Z+]/.test(value) ? value : value.replace(' ', 'T') + '+05:30').toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '';
const snapshot = value => typeof value === 'string' ? JSON.parse(value) : value;
const treatment = value => `${value.gst_applicable ? 'Charged' : 'Not charged'}${Number(value.enabled) ? '' : ' (pending CA acknowledgement)'}`;

export default function CustomerTypeGstSettings() {
  const [rules, setRules] = useState(null);
  const [message, setMessage] = useState(null);
  const [target, setTarget] = useState(null);
  const [charged, setCharged] = useState(true);
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const needsConfirmation = target?.customer_type === 'Residential' && !charged && !target.ca_acknowledged;

  async function load() {
    try { setRules((await api.get('/settings/gst-rules')).data.data); }
    catch { setMessage({ severity: 'error', text: 'Could not load GST rules. Refresh to retry.' }); }
  }
  useEffect(() => { load(); }, []);

  function edit(rule) {
    setTarget(rule); setCharged(rule.gst_applicable); setReason(''); setConfirmed(false); setName(''); setError('');
  }
  async function save() {
    setSaving(true); setError('');
    try {
      const response = await api.put(`/settings/gst-rules/${target.customer_type}`, {
        gst_applicable: charged, version: target.version, reason: reason.trim(),
        ca_confirmed: confirmed, acknowledgement_name: name.trim(),
      });
      setRules(response.data.data); setTarget(null); setHistory(null); setCursor(null);
      setMessage({ severity: 'success', text: 'Rule saved with an audit entry. New quotations and drafts use it on calculation or issue; issued documents retain their saved treatment.' });
    } catch (failure) {
      setError(failure.response?.data?.message || 'Could not save this rule.');
      if (failure.response?.status === 409) await load();
    } finally { setSaving(false); }
  }
  async function loadHistory(before = null) {
    setLoadingHistory(true);
    try {
      const response = await api.get('/settings/gst-rules/audit', { params: before ? { before } : {} });
      setHistory(previous => before ? [...previous, ...response.data.data] : response.data.data);
      setCursor(response.data.next_cursor);
    } catch { setMessage({ severity: 'error', text: 'Could not load GST rule history.' }); }
    finally { setLoadingHistory(false); }
  }

  return <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, mb: 3, borderRadius: 3 }}>
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1}>
      <Box><Typography variant="h6">GST rules by customer type</Typography>
        <Typography variant="body2" color="text.secondary">Super Admin controls the central policy. Every change is recorded; adding a reason is optional.</Typography></Box>
      <Button variant="outlined" startIcon={<HistoryOutlined/>} sx={{alignSelf: "flex-start",flexShrink:0}} onClick={() => loadHistory()} disabled={loadingHistory}>View rule history</Button>
    </Stack>
    <Alert severity="info" sx={{ my: 2 }}>Quotation drafts use these rules on calculation and issue. Issued documents retain their saved treatment. Invoice drafts use the same rules, and linked invoices inherit the quotation treatment.</Alert>
    {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
    {!rules ? <Button onClick={load}>Load GST rules</Button> : <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
      {rules.map(rule => <Paper key={rule.customer_type} variant="outlined" sx={{ p: 2.5, borderRadius: 3, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.75 }}>
        <Typography fontWeight={800}>{rule.customer_type}</Typography>
        <Chip sx={{ my: 1, mb: 1.5, bgcolor: rule.gst_applicable ? "#EFF6FF" : "#ECFDF5", color: rule.gst_applicable ? "#1D4ED8" : "#047857", fontWeight: 700 }} size="small" color={rule.enabled ? (rule.gst_applicable ? 'primary' : 'default') : 'warning'} label={rule.gst_applicable ? 'Charged' : 'Not charged'} />
        {!rule.enabled && <Typography variant="body2" color="warning.dark">Pending CA acknowledgement. This rule is not active.</Typography>}
        {rule.customer_type === 'Industrial' && <Typography variant="body2" color="text.secondary">Default: charged. Confirm this treatment with the client.</Typography>}
        {rule.ca_acknowledged && <Typography variant="caption" display="block" sx={{ display: 'block', overflowWrap: 'anywhere' }}>CA confirmation recorded by {rule.ca_acknowledged_name} on {date(rule.ca_acknowledged_at)} IST.</Typography>}
        <Button variant="outlined" startIcon={<EditOutlined/>} onClick={() => edit(rule)} sx={{ mt: "auto", alignSelf: "stretch" }}>{rule.enabled ? `Edit ${rule.customer_type} rule` : 'Review and activate Residential rule'}</Button>
      </Paper>)}
    </Box>}
    {history && <Box sx={{ mt: 3 }}><Typography fontWeight={800}>Rule change history</Typography>
      {!history.length && <Typography variant="body2" sx={{ mt: 1 }}>No rule changes recorded.</Typography>}
      {history.map(entry => <Box key={entry.id} sx={{ py: 1.5, borderBottom: '1px solid', borderColor: 'divider', overflowWrap: 'anywhere' }}>
        <Typography variant="body2" fontWeight={700}>{entry.customer_type}: {treatment(snapshot(entry.old_value))} → {treatment(snapshot(entry.new_value))}</Typography>
        <Typography variant="body2">Reason: {entry.reason}</Typography>
        <Typography variant="caption" color="text.secondary">{entry.actor_name} · {date(entry.created_at)} IST</Typography>
      </Box>)}
      {cursor && <Button disabled={loadingHistory} onClick={() => loadHistory(cursor)}>Load older changes</Button>}
    </Box>}
    <Dialog open={Boolean(target)} onClose={() => !saving && setTarget(null)} fullWidth maxWidth="sm">
      <DialogTitle>{target?.customer_type} GST rule</DialogTitle>
      <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField select label="GST treatment" value={charged ? 'charged' : 'not_charged'} onChange={event => setCharged(event.target.value === 'charged')}>
          <MenuItem value="charged">Charged</MenuItem><MenuItem value="not_charged">Not charged</MenuItem>
        </TextField>
        <TextField label="Reason (optional)" multiline minRows={3} value={reason} onChange={event => setReason(event.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
        {needsConfirmation && <>
          <Alert severity="warning">Before activating residential Not charged, record the company's confirmation with its CA. This acknowledgement records your declaration; it is not tax advice from the CRM.</Alert>
          <FormControlLabel control={<Checkbox checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />} label="The company has confirmed this residential GST treatment with its CA." />
          <TextField required label="Your full name for the acknowledgement" value={name} onChange={event => setName(event.target.value)} slotProps={{ htmlInput: { maxLength: 150 } }} />
        </>}
      </Stack></DialogContent>
      <DialogActions><Button disabled={saving} onClick={() => setTarget(null)}>Cancel</Button><Button variant="contained" onClick={save} disabled={saving || (needsConfirmation && (!confirmed || !name.trim()))}>{saving ? <CircularProgress size={20} /> : 'Save rule and audit'}</Button></DialogActions>
    </Dialog>
  </Paper>;
}
