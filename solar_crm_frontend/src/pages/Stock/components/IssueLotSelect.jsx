import { useEffect, useState } from 'react';
import { Box, TextField, MenuItem, Typography, Alert } from '@mui/material';
import api from '../../../api/axios';
import { rateText, IssueLines } from './StockLots';
export default function IssueLotSelect({
  itemId,
  value,
  onChange,
  quantity,
  editing = false
}) {
  const [lots, setLots] = useState([]),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false);
  useEffect(() => {
    let active = true;
    setLots([]);
    setError('');
    if (!itemId) return;
    setLoading(true);
    api.get(`/stock/items/${itemId}/lots`).then(r => {
      if (active) setLots(r.data.data || []);
    }).catch(() => {
      if (active) setError('Lot availability could not load. Reopen to retry; the server will validate stock.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [itemId]);
  let left = Math.max(0, Number(quantity) || 0);
  const lines = [];
  for (const lot of lots) {
    if (value && lot.lot_key !== value) continue;
    const q = Math.min(left, Number(lot.remaining_quantity));
    if (q > 0) {
      lines.push({
        ...lot,
        quantity: q,
        total_value: q * Number(lot.unit_price || 0)
      });
      left -= q;
    }
  }
  return <Box sx={{
    gridColumn: '1 / -1'
  }}><TextField select fullWidth size="small" label="Issue from" value={value || ''} disabled={loading} onChange={e => onChange(e.target.value)}>
    <MenuItem value="">Oldest first (FIFO)</MenuItem>
    {lots.filter(l => editing || Number(l.remaining_quantity) > 0 || l.lot_key === value).map(l => <MenuItem key={l.lot_key} value={l.lot_key} sx={{
        whiteSpace: 'normal'
      }}>{l.transaction_number} · {rateText(l.unit_price)} · {l.remaining_quantity} left</MenuItem>)}
  </TextField>{error && <Alert severity="warning" sx={{
      mt: 1
    }}>{error}</Alert>}
    {editing ? <Typography variant="caption" color="text.secondary">Availability and cost are recalculated at the transaction date when saved. Other FIFO issues may be reallocated.</Typography> : <>
      <IssueLines lines={lines} />{left > 0 && !loading && Number(quantity) > 0 && <Alert severity="warning" sx={{
        mt: 1
      }}>Selected stock cannot cover this quantity.</Alert>}
      {!!lines.length && <Typography variant="caption" fontWeight={700}>Estimated issue cost: Rs. {lines.reduce((n, l) => n + l.total_value, 0).toLocaleString('en-IN')}{lines.some(l => l.unit_price == null) ? ' · Includes stock with rate not recorded (Rs. 0 cost)' : ''}</Typography>}
    </>}
  </Box>;
}
