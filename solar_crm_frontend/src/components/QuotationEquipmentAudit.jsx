import { useEffect, useState } from 'react';
import { Alert, Box, Typography } from '@mui/material';
import api from '../api/axios';

export default function QuotationEquipmentAudit({ id }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api.get(`/quotation-governance/${id}/equipment-audit`).then(response => { if (active) setRows(response.data.data); }).catch(() => { if (active) setError('Equipment audit could not be loaded.'); });
    return () => { active = false; };
  }, [id]);
  return <Box sx={{ mb: 3 }}>
    <Typography fontWeight={800}>BOM revision audit</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {rows && !rows.length && <Alert severity="info">No equipment audit captured yet. Existing revision snapshots remain below; the next explicit edit captures the current baseline.</Alert>}
    {rows?.map(row => <Box component="details" key={row.id} sx={{ my: 1, p: 1.5, border: '1px solid #CBD5E1', borderRadius: 1 }}>
      <summary>Revision {row.revision_number} · {row.capture_kind === 'baseline' ? 'Captured baseline' : `${row.changes.length} changed fields`} · {row.captured_by_name || `User ${row.captured_by ?? 'unknown'}`}</summary>
      <Typography variant="caption">Captured {new Date(row.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. Baseline capture time is not the original document issue time.</Typography>
      <Typography variant="caption" display="block" sx={{ overflowWrap: 'anywhere' }}>SHA-256: {row.snapshot_hash}</Typography>
      {row.changes.map(change => <Box key={change.field} sx={{ my: 1 }}><Typography variant="body2" fontWeight={700}>{change.field}</Typography><Box component="pre" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 11, bgcolor: '#F8FAFC', p: 1 }}>{JSON.stringify({ before: change.old_value, after: change.new_value }, null, 2)}</Box></Box>)}
    </Box>)}
  </Box>;
}
