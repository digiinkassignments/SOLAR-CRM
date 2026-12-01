import { useEffect, useState } from 'react';
import { Alert, Box, Button, Paper, TextField, Typography } from '@mui/material';
import api from '../../api/axios';
const fields = { new_contact_days: 'New lead: no contact (days)', other_contact_days: 'Other leads: no contact (days)', quote_idle_days: 'Quotation idle (days)', survey_warning_hours: 'Upcoming survey (hours)' };
export default function LeadAlertSettings() {
  const [values, setValues] = useState(null);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { api.get('/settings/lead-alerts').then(response => setValues(response.data.data)).catch(() => setMessage({ severity: 'error', text: 'Could not load lead alert settings.' })); }, []);
  async function save() {
    setSaving(true);
    try {
      const payload = Object.fromEntries(Object.keys(fields).map(key => [key, Number(values[key])]));
      const response = await api.put('/settings/lead-alerts', payload);
      setValues(response.data.data);
      setMessage({ severity: 'success', text: 'Saved. Lead alerts use these thresholds on the next refresh.' });
    } catch (error) { setMessage({ severity: 'error', text: error.response?.data?.message || 'Could not save settings.' }); }
    finally { setSaving(false); }
  }
  return <Paper variant="outlined" sx={{ p: 3, mb: 3, borderRadius: 3 }}>
    <Typography variant="h6">Lead alert thresholds</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>All lead views use server alerts in Asia/Kolkata (IST). Up to three alerts appear, urgent first. Contact means a connected call, completed meeting, or a legacy call/meeting/WhatsApp entry without an outcome.</Typography>
    {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
    {values && <><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
      {Object.entries(fields).map(([key, label]) => <TextField key={key} label={label} value={values[key]} type="number" inputProps={{ min: 1, max: 365, step: 1 }} onChange={event => setValues(previous => ({ ...previous, [key]: event.target.value }))} />)}
    </Box><Button sx={{ mt: 2 }} variant="contained" disabled={saving} onClick={save}>Save alert thresholds</Button></>}
  </Paper>;
}
