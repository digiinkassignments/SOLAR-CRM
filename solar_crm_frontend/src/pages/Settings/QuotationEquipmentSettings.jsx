import { useEffect, useState } from 'react';
import { Alert, Button, Paper, Stack, TextField, Typography } from '@mui/material';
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
      <Button disabled={!admin || busy} onClick={save} variant="contained" sx={{ alignSelf: 'flex-start' }}>Save equipment warning settings</Button></>}
  </Stack></Paper>;
}
