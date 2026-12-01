import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Stack, TextField, Typography } from '@mui/material';
import api from '../../api/axios';
import { invoiceMoney as money, invoiceDate } from './invoiceDocumentHelpers';

export default function InvoiceCorrectionDialog({ invoice, onClose, onChanged, onReplacement, canCorrect }) {
  const [data, setData] = useState(null), [error, setError] = useState(''), [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false), [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  async function load() {
    try { setData((await api.get(`/invoices/${invoice.id}/billing`)).data.data); }
    catch(e) { setError(e.response?.data?.message || 'Could not load billing history.'); }
  }
  useEffect(() => { setData(null); setError(''); setReason(''); setRequestKey(crypto.randomUUID()); load(); }, [invoice.id]);
  async function credit() {
    setBusy(true); setError('');
    try {
      await api.post(`/invoices/${invoice.id}/credit-notes`, { reason, request_key: requestKey });
      setReason(''); await load(); onChanged();
    } catch(e) { setError(e.response?.data?.message || 'Could not issue credit note. Retry with the same request.'); }
    finally { setBusy(false); }
  }
  const remaining = data ? Math.max(0, Number(data.invoice.gross_total) - Number(data.credited_amount)) : 0;
  return <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" slotProps={{paper:{sx:{borderRadius:3}}}}>
    <DialogTitle>Billing history & corrections<Typography variant="body2" color="text.secondary">{invoice.invoice_number}</Typography></DialogTitle>
    <DialogContent><Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}
      {!data && !error && <CircularProgress size={28} />}
      {data && <>
        <Alert severity="info">The issued document stays unchanged. Credit notes reduce the amount receivable; they do not record a cash refund or move existing payments to a new invoice.</Alert>
        <Stack direction="row" justifyContent="space-between"><Typography>Original invoice</Typography><Typography fontWeight={700}>{money(data.invoice.gross_total)}</Typography></Stack>
        <Stack direction="row" justifyContent="space-between"><Typography>Credit notes issued</Typography><Typography fontWeight={700}>{money(data.credited_amount)}</Typography></Stack>
        {data.credit_notes.map(note => <Box key={note.credit_note_id || note.id} sx={{p:2,border:'1px solid #e2e8f0',borderRadius:2}}>
          <Typography fontWeight={700}>{note.invoice_number || note.reference}</Typography>
          <Typography variant="body2">{money(note.gross_total ?? note.amount)} · {invoiceDate(note.invoice_date || note.credit_date)}</Typography>
          <Typography variant="body2" color="text.secondary">{note.notes || note.reason || 'Historical ledger credit'}</Typography>
          {note.public_token && <Button size="small" onClick={() => window.open(`/invoice/${invoice.public_token}?credit=${note.public_token}`, '_blank','noopener,noreferrer')}>View / download credit note</Button>}
        </Box>)}
        {canCorrect && data.invoice.status !== 'Draft' && remaining > 0 && <>
          <Divider /><Typography variant="subtitle1" fontWeight={700}>Credit remaining invoice value</Typography>
          <Typography variant="body2">This issues a credit note for {money(remaining)}, retaining the original GST treatment. You can then prepare a corrected replacement invoice.</Typography>
          <TextField required multiline minRows={2} label="Reason for correction" value={reason} onChange={e => setReason(e.target.value)} disabled={busy} slotProps={{htmlInput:{maxLength:1000}}} />
          <Button color="error" variant="outlined" disabled={busy || !reason.trim()} onClick={credit}>{busy ? 'Issuing credit note…' : `Issue credit note · ${money(remaining)}`}</Button>
        </>}
        {canCorrect && remaining === 0 && <Button variant="contained" onClick={() => onReplacement(data.invoice)}>Create replacement draft</Button>}
        <Divider /><Typography variant="subtitle2">Audit trail</Typography>
        {data.audit.map(item => <Box key={item.id}><Typography variant="body2" fontWeight={700}>{item.action}</Typography><Typography variant="caption" color="text.secondary">User #{item.actor_id} · {invoiceDate(item.created_at)} · {item.reason}</Typography></Box>)}
      </>}
    </Stack></DialogContent>
    <DialogActions><Button disabled={busy} onClick={onClose}>Close</Button></DialogActions>
  </Dialog>;
}
