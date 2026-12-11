import { useState } from 'react';
import { Box, Stack, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Alert } from '@mui/material';
import { useAuth } from '../../../context/AuthContext';
import { portalRole } from '../../../utils/portalRoles';
import api from '../../../api/axios';
export const rateText = rate => rate == null ? 'Rate not recorded' : `Rs. ${Number(rate).toLocaleString('en-IN')}`;
export default function StockLots({
  item,
  onSaved
}) {
  const {
    user
  } = useAuth();
  const editable = Number(user?.role_id) === 1 || portalRole(user) === 'finance';
  const [editing, setEditing] = useState(null),
    [rate, setRate] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const rows = (item.lots || []).filter(l => Number(l.remaining_quantity) > 0 || l.transaction_id == null);
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api.put(`/stock/items/${item.id}/opening-rate`, {
        unit_price: rate,
        previous_rate: editing.unit_price
      });
      setEditing(null);
      onSaved?.();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not save rate');
    } finally {
      setBusy(false);
    }
  };
  return <Box sx={{
    mt: 1.5
  }}><Typography variant="caption" fontWeight={800}>Rate-wise lots · FIFO</Typography>
    <Stack gap={.75} sx={{
      mt: .5
    }}>{rows.map(l => <Box key={l.lot_key} sx={{
        px: 1,
        py: .75,
        border: '1px solid #E2E8F0',
        borderRadius: 1.5
      }}>
      <Typography variant="body2">{rateText(l.unit_price)}: <strong>{l.remaining_quantity} {item.unit} left</strong></Typography>
      <Typography variant="caption" color="text.secondary">{l.transaction_number} · {new Date(l.received_at).toLocaleDateString('en-IN')}</Typography>
      {editable && l.transaction_id == null && <Button size="small" onClick={() => {
          setEditing(l);
          setRate(l.unit_price ?? '');
          setError('');
        }}>Edit opening rate</Button>}
    </Box>)}{!rows.length && <Typography variant="caption" color="text.secondary">No stock left in lots.</Typography>}</Stack>
    <Dialog open={!!editing} onClose={() => !busy && setEditing(null)} fullWidth maxWidth="xs"><DialogTitle>Opening lot rate</DialogTitle><DialogContent><Stack gap={2} sx={{
          pt: 1
        }}>
      <Alert severity="info">Updating this cost rate revalues stock issues from the opening lot. Customer quotation prices stay unchanged.</Alert>
      {error && <Alert severity="error">{error}</Alert>}<TextField label="Opening unit cost" type="number" value={rate} onChange={e => setRate(e.target.value)} inputProps={{
            min: 0,
            step: .01
          }} />
    </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={() => setEditing(null)}>Cancel</Button><Button variant="contained" disabled={busy || rate === ''} onClick={save}>Save rate</Button></DialogActions></Dialog>
  </Box>;
}
export function IssueLines({
  lines = []
}) {
  if (!lines.length) return null;
  return <Stack gap={.5} sx={{
    mt: 1
  }}>{lines.map(l => <Typography key={l.lot_key} variant="caption" sx={{
      overflowWrap: 'anywhere'
    }}>{l.transaction_number}: {l.quantity} × {rateText(l.unit_price)} = Rs. {Number(l.total_value).toLocaleString('en-IN')}</Typography>)}</Stack>;
}
