import { useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Stack, TextField, Button, Alert } from '@mui/material';
import api from '../../api/axios';
import toast from 'react-hot-toast';
export function assumptionsText(value) {
  if (!value) return 'Loading 25-year assumptions...';
  const maintenance = value.annual_maintenance == null ? 'Maintenance cost not included' : `Rs. ${Number(value.annual_maintenance).toLocaleString('en-IN')}/year maintenance after ${value.free_maintenance_years} free years`;
  return `${value.tariff_escalation_percent}% yearly tariff increase; ${value.annual_degradation_percent}% yearly panel degradation; ${value.free_maintenance_years} free maintenance years. ${maintenance}.`;
}
export default function CashflowSettingsEditor({
  open,
  onClose,
  onSaved
}) {
  const [draft, setDraft] = useState(null),
    [saving, setSaving] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setDraft(null);
    setError('');
    let active = true;
    api.get('/calculator/assumptions').then(r => {
      if (active) setDraft(r.data.data);
    }).catch(() => {
      if (active) setError('Could not load assumptions. Reopen to retry.');
    });
    return () => {
      active = false;
    };
  }, [open]);
  const save = async () => {
    setSaving(true);
    try {
      await api.put('/calculator/assumptions', draft);
      toast.success('25-year assumptions saved');
      onSaved();
      onClose();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not save assumptions');
    } finally {
      setSaving(false);
    }
  };
  return <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm" PaperProps={{
    sx: {
      borderRadius: 2
    }
  }}>
    <DialogTitle>Edit 25-year assumptions</DialogTitle>
    <DialogContent><Stack spacing={2} sx={{
        pt: 1
      }}>
      <Alert severity="info">These company defaults apply to future calculations and new quotations. Existing quotations retain their saved assumptions.</Alert>
      {error && <Alert severity="error">{error}</Alert>}
      {draft && <>
        {[['tariff_escalation_percent', 'Yearly tariff increase (%)', 30], ['annual_degradation_percent', 'Yearly panel degradation (%)', 10], ['free_maintenance_years', 'Free maintenance years', 25], ['annual_maintenance', 'Yearly maintenance cost after free years (Rs.)', 10000000]].map(([key, label, max]) => <TextField key={key} label={label} type="number" value={draft[key] ?? ''} onChange={e => setDraft({
            ...draft,
            [key]: e.target.value
          })} inputProps={{
            min: 0,
            max,
            step: key === 'free_maintenance_years' ? 1 : 'any'
          }} helperText={key === 'annual_maintenance' ? 'Optional. Leave blank to exclude maintenance cost.' : undefined} />)}
        <Alert severity={draft.annual_maintenance === null || draft.annual_maintenance === '' ? 'warning' : 'info'}>{assumptionsText({
              ...draft,
              annual_maintenance: draft.annual_maintenance === '' ? null : draft.annual_maintenance
            })}</Alert>
      </>}
    </Stack></DialogContent>
    <DialogActions><Button onClick={onClose} disabled={saving}>Cancel</Button><Button variant="contained" onClick={save} disabled={!draft || saving}>{saving ? 'Saving...' : 'Save assumptions'}</Button></DialogActions>
  </Dialog>;
}
