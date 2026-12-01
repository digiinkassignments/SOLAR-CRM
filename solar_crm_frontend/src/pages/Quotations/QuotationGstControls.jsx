import { useEffect, useState } from 'react';
import { Alert, FormControlLabel, MenuItem, Stack, Switch, TextField, Typography } from '@mui/material';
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

export default function QuotationGstControls({
  customerType,
  onType,
  mode,
  onMode,
  preview,
  issued,
  override,
  onOverride,
  onOverrideValue,
  lockedMessage,
  methodLocked = false,
}) {
  const isResidential = String(customerType || '').toLowerCase() === 'residential';
  const gstOn = isResidential ? Boolean(override) : Boolean(customerType);

  return (
    <Stack spacing={2} sx={{ my: 2 }}>
      <TextField
        select
        required
        fullWidth
        label="Customer type"
        value={customerType || ''}
        onChange={(event) => {
          const nextType = event.target.value;
          onType(nextType);
          if (String(nextType).toLowerCase() === 'residential') {
            onOverride?.(false);
            onOverrideValue?.(false);
          } else {
            onOverride?.(false);
            onOverrideValue?.(true);
          }
        }}
        disabled={issued}
      >
        {!customerType && (
          <MenuItem value="">
            {issued ? 'Legacy document — type not recorded' : 'Choose customer type'}
          </MenuItem>
        )}
        {['Residential', 'Commercial', 'Industrial'].map((type) => (
          <MenuItem key={type} value={type}>
            {type}
          </MenuItem>
        ))}
      </TextField>

      {issued && (
        <Typography variant="caption">
          {lockedMessage || 'Issued document: customer type and GST treatment are locked.'}
        </Typography>
      )}

      {isResidential && !issued && (
        <FormControlLabel
          control={
            <Switch
              checked={Boolean(override)}
              onChange={(event) => {
                const checked = event.target.checked;
                onOverride?.(checked);
                onOverrideValue?.(checked);
              }}
            />
          }
          label="GST is not charged for Residential by default. Turn on GST for this document."
        />
      )}

      {preview.pending && <Typography variant="body2">Calculating totals…</Typography>}
      {preview.error && <Alert severity="error">{preview.error}</Alert>}

      {gstOn && (
        <TextField
          select
          fullWidth
          label="GST calculation method"
          disabled={methodLocked}
          value={mode === 'none' ? 'solar_composite' : mode}
          onChange={(event) => onMode(event.target.value)}
        >
          <MenuItem value="solar_composite">70:30 Solar Composite (8.9%)</MenuItem>
          <MenuItem value="itemised">Itemised GST</MenuItem>
        </TextField>
      )}
    </Stack>
  );
}
