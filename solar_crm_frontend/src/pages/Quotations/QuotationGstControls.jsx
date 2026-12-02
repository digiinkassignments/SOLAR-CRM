import { useEffect, useState } from 'react';
import { Alert, Checkbox, Switch, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material';
import api from '../../api/axios';

export function useQuotationGstPreview(open, input) {
  const key = JSON.stringify(input);
  const [result, setResult] = useState({ key: '', data: null, error: '' });
  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const response = await api.post('/quotations/gst-preview', JSON.parse(key));
        if (active) setResult({ key, data: response.data.data, error: '' });
      } catch (error) {
        if (active) setResult({ key, data: null, error: error.response?.data?.message || 'Could not calculate GST. Please retry.' });
      }
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [open, key]);
  return { data: result.key === key ? result.data : null, error: result.key === key ? result.error : '', pending: result.key !== key };
}

export default function QuotationGstControls({ customerType, onType, mode, onMode, preview, isAdmin, issued, override, onOverride, overrideValue, onOverrideValue, reason, onReason, draft, onDraft, documentLabel = "quotation", lockedMessage, methodLocked = false, applicable, onApplicable }) {
  const policy = preview.data?.policy;
  const residentialChoice = documentLabel === 'quotation' && customerType === 'Residential';
  return <Stack spacing={2} sx={{ my: 2 }}>
    <TextField select fullWidth label="Customer type" value={customerType || ''} onChange={event => onType(event.target.value)} disabled={issued}>
      {!customerType && <MenuItem value="">{issued ? 'Legacy document — type not recorded' : 'Choose customer type'}</MenuItem>}
      {['Residential', 'Commercial', 'Industrial'].map(type => <MenuItem key={type} value={type}>{type}</MenuItem>)}
    </TextField>
    {issued && <Typography variant="caption">{lockedMessage || "Issued quotation: customer type and GST treatment are locked. Duplicate it to create a new draft."}</Typography>}
    {preview.pending && <Typography variant="body2">Calculating GST from company rules…</Typography>}
    {preview.error && <Alert severity="error">{preview.error}</Alert>}
    {policy && <Alert severity={policy.gst_exception ? 'warning' : 'info'}>
      {policy.gst_exception ? `GST exception — ${policy.gst_override_reason}` : `GST ${policy.gst_applicable ? 'charged' : 'not charged'}${policy.customer_type ? ` for ${policy.customer_type}` : ' (historical treatment)'}.`}
    </Alert>}
    {residentialChoice && <FormControlLabel control={<Switch checked={Boolean(applicable)} disabled={issued} onChange={event=>onApplicable?.(event.target.checked)}/>} label="Charge GST on this quotation"/>}
    {policy?.gst_applicable && <TextField select fullWidth label="GST calculation method" disabled={methodLocked} value={mode === 'none' ? 'solar_composite' : mode} onChange={event => onMode(event.target.value)}>
      <MenuItem value="solar_composite">70:30 Solar Composite (8.9%)</MenuItem><MenuItem value="itemised">Itemised GST</MenuItem>
    </TextField>}
    {isAdmin && !issued && !residentialChoice && <>
      <FormControlLabel control={<Checkbox checked={override} onChange={event => onOverride(event.target.checked)} />} label={`Use a Super Admin GST exception for this ${documentLabel}`} />
      {override && <>
        <TextField select label="Exception GST treatment" value={overrideValue ? 'charged' : 'not_charged'} onChange={event => onOverrideValue(event.target.value === 'charged')}>
          <MenuItem value="charged">Charged</MenuItem><MenuItem value="not_charged">Not charged</MenuItem>
        </TextField>
        <TextField multiline minRows={2} label="Reason (optional)" value={reason} onChange={event => onReason(event.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
      </>}
    </>}
    {onDraft && <FormControlLabel control={<Checkbox checked={draft} onChange={event => onDraft(event.target.checked)} />} label="Save as draft (customer type can be changed before issue)" />}
  </Stack>;
}
