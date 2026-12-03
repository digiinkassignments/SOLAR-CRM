import { useEffect, useState } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, Paper, Stack, TextField, Typography } from '@mui/material';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';

export default function QuotationEquipmentSettings() {
  const { user } = useAuth();
  const admin = Number(user?.role_id) === 1;
  const [value, setValue] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    api.get('/quotations/equipment-settings').then(response => setValue(response.data.data))
      .catch(() => setError('Could not load equipment warning settings.'));
  }, []);
  const save = async () => {
    setBusy(true); setError(''); setSaved(false);
    try { const response = await api.put('/quotations/equipment-settings', value); setValue(response.data.data); setSaved(true); }
    catch (failure) { setError(failure.response?.data?.message || 'Could not save ratio limits.'); }
    finally { setBusy(false); }
  };
  return <Paper variant="outlined" sx={{ p: 3, borderRadius: 3 }}><Stack spacing={2}>
    <Typography variant="h6" fontWeight={800}>Quotation equipment warnings</Typography>
    <Typography variant="body2">Ratio = inverter capacity (kW) / panel total (kWp). Outside these limits, show a warning and allow confirmation. Initial range: 0.8–1.5; Super Admin can change it for this company.</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {saved && <Alert severity="success">Equipment warning settings saved.</Alert>}
    {value && <>{['inverter_ratio_min', 'inverter_ratio_max'].map(name => <TextField key={name} type="number" label={name.endsWith('min') ? 'Minimum inverter / panel ratio' : 'Maximum inverter / panel ratio'} value={value[name]} disabled={!admin || busy} inputProps={{ min: 0.001, max: 100, step: 0.001 }} onChange={event => { setSaved(false); setValue(previous => ({ ...previous, [name]: event.target.value })); }} />)}
      <Typography fontWeight={700}>Company-approved equipment HSN/SAC defaults</Typography>
      <Alert severity="info">Enter codes approved for this company. Blank entries remain unspecified. Saving a classification change requires your approval acknowledgement and reference; no code is activated automatically.</Alert>
      <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(2,minmax(0,1fr))'},gap:2}}>{['panels', 'inverter', 'structure', 'cables', 'boxes', 'earthing', 'meters', 'installation', 'turnkey', 'other'].map(key => <TextField key={key} size="small" label={`${key === 'turnkey' ? 'Complete turnkey package' : key} — HSN/SAC`} value={value.hsn_codes?.[key] || ''} disabled={!admin || busy} inputProps={{ maxLength: 12, inputMode: 'numeric' }} onChange={event => { setSaved(false); setValue(previous => ({ ...previous, hsn_confirm_approved: false, hsn_codes: { ...previous.hsn_codes, [key]: event.target.value } })); }} />)}</Box>
      <FormControlLabel control={<Checkbox disabled={!admin || busy} checked={Boolean(value.hsn_confirm_approved)} onChange={event => setValue(previous => ({ ...previous, hsn_confirm_approved: event.target.checked }))} />} label="I confirm these HSN/SAC codes are approved for this company." />
      <TextField label="Approval reference / reason" disabled={!admin || busy} value={value.hsn_approval_reason || ''} onChange={event => setValue(previous => ({ ...previous, hsn_approval_reason: event.target.value }))} inputProps={{ maxLength: 1000 }} />
      {value.hsn_approved && <Typography variant="caption">Approved configuration saved; subsequent changes require a fresh acknowledgement.</Typography>}
      <Button disabled={!admin || busy} onClick={save} variant="contained" sx={{ alignSelf: 'flex-start' }}>Save equipment warning settings</Button></>}
  </Stack></Paper>;
}
