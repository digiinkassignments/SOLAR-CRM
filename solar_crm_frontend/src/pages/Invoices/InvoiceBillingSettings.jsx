import { useEffect, useState } from 'react';
import { Alert, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import api from '../../api/axios';

export default function InvoiceBillingSettings() {
  const [data, setData] = useState(null);
  const [title, setTitle] = useState('Invoice');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  async function load() {
    try { const row = (await api.get('/settings/invoice-billing')).data.data; setData(row); setTitle(row.non_gst_title); }
    catch (e) { setMessage({ severity: 'error', text: e.response?.data?.message || 'Could not load invoice settings.' }); }
  }
  useEffect(() => { load(); }, []);
  async function save() {
    setBusy(true);
    try {
      const response = await api.put('/settings/invoice-billing', { non_gst_title: title, reason, version: data.version });
      setData(response.data.data); setReason(''); setMessage({ severity: 'success', text: 'Saved with an audit entry. Issued invoice titles remain unchanged.' });
    } catch (e) { setMessage({ severity: 'error', text: e.response?.data?.message || 'Could not save settings.' }); }
    finally { setBusy(false); }
  }
  return <Paper variant="outlined" sx={{ p: 2.5, mt: 3, borderRadius: 2 }}><Stack spacing={2}>
    <Typography variant="h6">Invoice titles & numbering</Typography>
    <Typography variant="body2" color="text.secondary">Commercial tax invoices use INV. Non-GST invoices use the independent BOS series, whichever title you choose. Credit notes use CN-GST or CN-NGST. Final numbers are assigned on issue.</Typography>
    {message && <Alert severity={message.severity}>{message.text}</Alert>}
    <TextField select label="Non-GST invoice title" value={title} onChange={e => setTitle(e.target.value)} disabled={!data || busy}>
      <MenuItem value="Invoice">Invoice</MenuItem><MenuItem value="Bill of Supply">Bill of Supply</MenuItem>
    </TextField>
    <TextField required label="Reason for changing the title" value={reason} onChange={e => setReason(e.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
    <Button variant="contained" disabled={!data || busy || !reason.trim() || title === data.non_gst_title} onClick={save}>Save invoice settings</Button>
  </Stack></Paper>;
}
