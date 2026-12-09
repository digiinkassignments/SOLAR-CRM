import { useEffect, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import api from '../../api/axios';
export async function downloadCustomerExport(id, format) {
  const response = await api.get(`/customers/${id}/export`, {
    params: {
      format
    },
    responseType: 'blob'
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `customer-${id}-export.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function CustomerDeleteDialog({
  customer,
  onClose,
  onDeleted
}) {
  const [preview, setPreview] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api.get(`/customers/${customer.id}/delete-preview`).then(r => {
      if (active) setPreview(r.data.data);
    }).catch(e => {
      if (active) setError(e.response?.data?.message || 'Could not load customer. Please reopen and retry.');
    });
    return () => {
      active = false;
    };
  }, [customer.id]);
  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await api.delete(`/customers/${customer.id}`);
      onDeleted();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not delete customer. Please retry.');
    } finally {
      setBusy(false);
    }
  };
  return <Dialog open fullWidth maxWidth="xs" onClose={() => !busy && onClose()} slotProps={{
    paper: {
      sx: {
        borderRadius: 3,
        backgroundColor: "#FFFFFF",
        backgroundImage: "none"
      }
    }
  }}>
 <DialogTitle sx={{
      fontWeight: 800
    }}>Delete customer</DialogTitle><DialogContent>
 <Typography fontWeight={700} sx={{
        mb: 1
      }}>{customer.customer_name}</Typography>
 <Typography>This customer will move to the recycle bin for 30 days.</Typography>
 {preview && <Alert severity={preview.open_projects || preview.balance_due > 0 ? 'warning' : 'info'} sx={{
        mt: 2
      }}>{preview.open_projects ? 'Open project. ' : ''}{preview.balance_due > 0 ? `Rs. ${Number(preview.balance_due).toLocaleString('en-IN')} due. ` : ''}All records are kept.</Alert>}
 {error && <Alert severity="error" sx={{
        mt: 2
      }}>{error}</Alert>}
 </DialogContent><DialogActions sx={{
      p: 2
    }}><Button disabled={busy} onClick={onClose}>Cancel</Button><Button variant="contained" color="error" disabled={busy || !preview} onClick={remove}>{busy ? 'Deleting...' : 'Delete'}</Button></DialogActions></Dialog>;
}
