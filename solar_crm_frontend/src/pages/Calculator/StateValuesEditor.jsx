import { useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, MenuItem, Stack, Typography, Alert } from '@mui/material';
import api from '../../api/axios';
import toast from 'react-hot-toast';
export default function StateValuesEditor({
  open,
  onClose,
  rows,
  onChange
}) {
  const [state, setState] = useState('Rajasthan');
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setDraft(rows.find(r => r.state === state) || null);
  }, [state, rows, open]);
  const save = async () => {
    setSaving(true);
    try {
      const {
        data
      } = await api.put(`/calculator/state-values/${encodeURIComponent(state)}`, draft);
      onChange(rows.map(r => r.state === state ? data.data : r));
      toast.success('State values saved with edit history');
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not save state values');
    } finally {
      setSaving(false);
    }
  };
  return <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm" PaperProps={{
    sx: {
      borderRadius: 2
    }
  }}>
    <DialogTitle>Edit state values</DialogTitle>
    <DialogContent><Stack spacing={2} sx={{
        pt: 1
      }}>
      <Alert severity="info">Generation: Global Solar Atlas PVOUT for the state capital or main city. Tariff: verify against the state SERC order. Blank state values use the national default. Changes apply to future calculations; saved quotations keep their original values.</Alert>
      <TextField select label="State or national default" value={state} onChange={e => setState(e.target.value)}>{rows.map(r => <MenuItem key={r.state} value={r.state}>{r.state}</MenuItem>)}</TextField>
      {draft && <>
        {[['units_per_kw_year', 'Units per kW per year'], ['residential', 'Residential tariff (Rs/kWh)'], ['commercial', 'Commercial tariff (Rs/kWh)'], ['industrial', 'Industrial tariff (Rs/kWh)']].map(([key, label]) => <TextField key={key} label={label} type="number" value={draft[key] ?? ''} onChange={e => setDraft({
            ...draft,
            [key]: e.target.value
          })} inputProps={{
            min: 0,
            step: 'any'
          }} helperText={state !== 'National default' ? 'Blank uses national default' : 'Required national fallback'} />)}
        <TextField label="Reference city / state capital" value={draft.reference_city || ''} onChange={e => setDraft({
            ...draft,
            reference_city: e.target.value
          })} />
        <TextField label="Generation source / PVOUT reference" multiline value={draft.generation_source || ''} onChange={e => setDraft({
            ...draft,
            generation_source: e.target.value
          })} />
        <TextField label="Tariff source / SERC order" multiline value={draft.tariff_source || ''} onChange={e => setDraft({
            ...draft,
            tariff_source: e.target.value
          })} />
        <TextField label="Source / approved reference" multiline value={draft.source || ''} onChange={e => setDraft({
            ...draft,
            source: e.target.value
          })} />
        <Typography variant="caption">Last updated: {draft.updated_at ? new Date(draft.updated_at).toLocaleString() : 'Source data not supplied yet'}{draft.updated_by ? ` by user #${draft.updated_by}` : ''}</Typography>
      </>}
    </Stack></DialogContent>
    <DialogActions><Button disabled={saving} onClick={onClose}>Close</Button><Button variant="contained" disabled={!draft || saving} onClick={save}>{saving ? 'Saving...' : 'Save state values'}</Button></DialogActions>
  </Dialog>;
}
