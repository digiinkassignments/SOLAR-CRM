import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import api from '../../api/axios';
import QuotationHistoryDialog from '../../components/QuotationHistoryDialog';

export default function QuotationEquipmentReview() {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [cursor, setCursor] = useState(0);
  const [scanned, setScanned] = useState(0);
  const [more, setMore] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [quote, setQuote] = useState(null);
  useEffect(() => { if (open) { setRows([]); setCursor(0); setScanned(0); setMore(true); setError(''); } }, [open]);
  const load = async () => {
    setBusy(true); setError('');
    try {
      const response = await api.get('/quotation-governance/equipment-review', { params: { after: cursor, limit: 100 } });
      const data = response.data.data;
      setRows(previous => [...previous, ...data.rows]); setCursor(data.next_cursor); setMore(data.has_more); setScanned(previous => previous + data.scanned);
    } catch (failure) { setError(failure.response?.data?.message || 'Equipment review report could not be loaded.'); }
    finally { setBusy(false); }
  };
  const download = () => {
    const cell = value => `"${String(value ?? '').replace(/^[=+@\-\t\r]/, "'$&").replace(/"/g, '""')}"`;
    const csv = [['Quotation', 'Customer', 'Status', 'Revision', 'Manual review', 'Original input available', 'Reasons'], ...rows.map(row => [row.quotation_number, row.customer_name, row.status, row.revision_number, 'Yes', row.original_input_available ? 'Yes' : 'No', row.reasons.join('; ')])].map(row => row.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'quotation-equipment-review-loaded-rows.csv'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <>
    <Button variant="outlined" sx={{ my: 2 }} onClick={() => setOpen(true)}>Old quotations: equipment data review</Button>
    <Dialog open={open} onClose={() => { if (!busy) setOpen(false); }} maxWidth="lg" fullWidth>
      <DialogTitle>Quotation equipment — manual review report</DialogTitle>
      <DialogContent><Stack spacing={2}>
        <Alert severity="info">Read-only report. Missing original data is flagged for manual review; it does not prove the historical PDF was wrong. Corrections require an explicit quotation revision or duplicate.</Alert>
        <Typography>{scanned} accessible quotations scanned · {rows.length} flagged in loaded batches. {more ? 'More records may remain.' : 'Scan complete.'}</Typography>
        {error && <Alert severity="error">{error}</Alert>}
        {rows.map(row => <Box key={row.id} sx={{ p: 2, border: '1px solid #E2E8F0', borderRadius: 2 }}>
          <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center"><Typography fontWeight={800}>{row.quotation_number} · {row.customer_name}</Typography><Chip size="small" color="warning" label="Manual review" /></Stack>
          <Typography variant="body2">{row.status} · Revision {row.revision_number} · {row.original_input_available ? 'Structured input recorded' : 'Original input incomplete / unavailable'}</Typography>
          {row.reasons.map(reason => <Typography variant="body2" key={reason}>• {reason}</Typography>)}
          <Button size="small" onClick={() => setQuote(row)}>Review history and audit</Button>
        </Box>)}
        {scanned > 0 && !rows.length && <Alert severity="success">No issues flagged in the scanned records.</Alert>}
        <Stack direction="row" spacing={1}><Button disabled={busy || !more} onClick={load} variant="contained">{busy ? 'Scanning...' : scanned ? 'Scan next 100' : 'Start scan'}</Button><Button disabled={!rows.length} onClick={download}>Download loaded report CSV</Button></Stack>
      </Stack></DialogContent>
      <DialogActions><Button disabled={busy} onClick={() => setOpen(false)}>Close</Button></DialogActions>
    </Dialog>
    <QuotationHistoryDialog quotation={quote} onClose={() => setQuote(null)} />
  </>;
}
