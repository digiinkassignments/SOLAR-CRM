import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import api from '../api/axios';
import { recordUrl } from './DuplicateGuard';

export default function DuplicateReport({ onChanged }) {
  const [open, setOpen] = useState(false),
    [rows, setRows] = useState([]),
    [error, setError] = useState(''),
    [merge, setMerge] = useState(null),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false);
  const load = async () => {
    setError('');
    try {
      setRows((await api.get('/duplicates/report')).data.data);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load possible duplicates.');
    }
  };
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/duplicates/merge', {
        source_id: merge.record_id,
        target_id: merge.original_id,
        confirm: true,
        reason,
      });
      setMerge(null);
      setReason('');
      await load();
      onChanged?.();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not merge.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        variant="outlined"
        onClick={() => {
          setOpen(true);
          load();
        }}
      >
        Possible duplicates
      </Button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Possible duplicates</DialogTitle>
        <DialogContent dividers>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <Alert severity="info" sx={{ mb: 2 }}>
            Merge keeps the original lead and moves the newer lead’s related records into it.
            Separate customer accounts or conflicting records require reconciliation first.
          </Alert>
          <Stack gap={2}>
            {rows.map((row) => (
              <Box key={row.id} sx={{ p: 2, border: '1px solid #E2E8F0', borderRadius: 2 }}>
                <Typography fontWeight={700}>
                  {row.record_name} →{' '}
                  {row.original_lead_name ||
                    row.original_customer_name ||
                    row.original_project_name ||
                    `${row.original_type} #${row.original_id}`}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {row.reason} · {row.remarks} · By {row.created_by_name || 'User'} ·{' '}
                  {new Date(row.created_at).toLocaleDateString('en-IN')}
                </Typography>
                <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 1 }}>
                  <Button
                    component="a"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={recordUrl({ kind: row.record_type, id: row.record_id })}
                  >
                    Open newer record
                  </Button>
                  <Button
                    component="a"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={recordUrl({ kind: row.original_type, id: row.original_id })}
                  >
                    Open original
                  </Button>
                  {row.record_type === 'lead' &&
                    (row.original_type === 'lead' || row.original_customer_lead_id) && (
                      <Button
                        color="warning"
                        onClick={() => {
                          setMerge({
                            ...row,
                            original_id:
                              row.original_type === 'lead'
                                ? row.original_id
                                : row.original_customer_lead_id,
                          });
                          setReason('');
                        }}
                      >
                        Review merge
                      </Button>
                    )}
                </Stack>
              </Box>
            ))}
          </Stack>
          {!rows.length && <Typography>No unresolved duplicate overrides.</Typography>}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setOpen(false)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(merge)} onClose={() => !busy && setMerge(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Confirm lead merge</DialogTitle>
        <DialogContent dividers>
          <Typography>
            Keep original lead #{merge?.original_id} and merge lead #{merge?.record_id}. The newer
            lead will leave active results. Timeline, notes and document records will be retained.
          </Typography>
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
          <TextField
            autoFocus
            fullWidth
            required
            multiline
            minRows={2}
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            inputProps={{ maxLength: 1000 }}
            sx={{ mt: 3 }}
          />
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setMerge(null)}>
            Cancel
          </Button>
          <Button
            color="warning"
            variant="contained"
            disabled={busy || !reason.trim()}
            onClick={submit}
          >
            {busy ? 'Merging…' : 'Confirm merge'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
