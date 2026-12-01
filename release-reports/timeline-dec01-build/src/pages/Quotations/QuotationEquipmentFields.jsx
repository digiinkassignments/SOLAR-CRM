import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import api from '../../api/axios';

const numbers = ['system_capacity_kw', 'panel_wattage_wp', 'panel_count', 'inverter_capacity_kw'];
export function equipmentSnapshot(value) {
  return { ...Object.fromEntries(numbers.map(name => [name, Number(value[name]) || null])), inverter_phase: value.inverter_phase || null };
}
export function equipmentIssue(value, draft = false) {
  for (const name of numbers) {
    const number = Number(value[name]);
    if (value[name] !== '' && value[name] != null && (!Number.isFinite(number) || number <= 0 || (name === 'panel_count' && !Number.isInteger(number)))) return 'Enter positive equipment values and a whole panel count.';
    if ((!draft || name === 'system_capacity_kw') && !number) return 'Enter system capacity, panel wattage, panel count and actual inverter capacity.';
  }
  if (!draft && JSON.stringify(value.equipment_confirmation) !== JSON.stringify(equipmentSnapshot(value))) return 'Confirm the equipment summary in Solar System Specifications before issuing.';
  return '';
}

export default function QuotationEquipmentFields({ value, onChange }) {
  const [limits, setLimits] = useState(null);
  const [settingsError, setSettingsError] = useState('');
  useEffect(() => {
    let active = true;
    api.get('/quotations/equipment-settings').then(response => { if (active) setLimits(response.data.data); })
      .catch(() => { if (active) setSettingsError('Ratio settings could not be loaded. Reopen the form to retry.'); });
    return () => { active = false; };
  }, []);
  const fields = [
    ['panel_model', 'Panel model'],
    ['panel_wattage_wp', 'Wattage per panel (Wp)', 'number'],
    ['panel_count', 'Panel count (Nos)', 'number'],
    ['panel_dcr', 'DCR', [['1', 'Yes'], ['0', 'No']]],
    ['inverter_model', 'Inverter model'],
    ['inverter_capacity_kw', 'Actual inverter capacity (kW)', 'number'],
    ['inverter_phase', 'Inverter phase', [['single', 'Single phase'], ['three', 'Three phase']]],
    ['structure_remarks', 'Structure remarks'],
  ];
  const total = Number(value.panel_count) * Number(value.panel_wattage_wp) / 1000;
  const capacity = Number(value.system_capacity_kw);
  const wattage = Number(value.panel_wattage_wp);
  const inverter = Number(value.inverter_capacity_kw);
  const suggestion = Number.isFinite(capacity) && Number.isFinite(wattage) && capacity > 0 && wattage > 0 ? Math.max(1, Math.round(capacity * 1000 / wattage)) : null;
  const ratio = total > 0 && inverter > 0 ? inverter / total : null;
  const snapshot = equipmentSnapshot(value);
  const confirmed = JSON.stringify(value.equipment_confirmation) === JSON.stringify(snapshot);
  const valid = numbers.every(name => Number.isFinite(Number(value[name])) && Number(value[name]) > 0) && Number.isInteger(Number(value.panel_count));
  return <Box>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
      {fields.map(([name, label, type]) => <TextField key={name} fullWidth size="small" label={label}
        value={value[name] ?? ''} onChange={event => onChange(name, event.target.value)}
        type={type === 'number' ? 'number' : 'text'} select={Array.isArray(type)}
        slotProps={{ htmlInput: type === 'number' ? { min: name === 'panel_count' ? 1 : 0.001, step: name === 'panel_count' ? 1 : '0.001' } : { maxLength: name === 'structure_remarks' ? 4000 : 255 } }}>
        {Array.isArray(type) && [<MenuItem key="empty" value="">Not specified</MenuItem>, ...type.map(([id, text]) => <MenuItem key={id} value={id}>{text}</MenuItem>)]}
      </TextField>)}
    </Box>
    <Stack spacing={1} sx={{ mt: 1.5 }}>
      {suggestion && !value.panel_count && <Alert severity="info" action={<Button onClick={() => onChange('panel_count', String(suggestion))}>Use {suggestion} panels</Button>}>Suggested count: {suggestion} (nearest whole number). Apply or enter your own count above.</Alert>}
      <Typography variant="body2">Entered capacity: {capacity > 0 ? `${capacity} kW` : 'Not entered'}. Panels: {total > 0 ? `${value.panel_count} × ${wattage} Wp = ${Number(total.toFixed(3))} kWp` : 'Enter count and wattage'}. Inverter: {inverter > 0 ? `${inverter} kW` : 'Not entered'}.</Typography>
      {total > 0 && capacity > 0 && Math.abs(total - capacity) > 0.0005 && <Alert severity="warning">Panel total {Number(total.toFixed(3))} kWp differs from entered capacity {capacity} kW. Verify both values, then confirm below.</Alert>}
      {limits && ratio && (ratio < Number(limits.inverter_ratio_min) || ratio > Number(limits.inverter_ratio_max)) && <Alert severity="warning">Inverter / panel capacity ratio is {ratio.toFixed(3)}, outside the configured range {limits.inverter_ratio_min}–{limits.inverter_ratio_max}. Verify the equipment combination; this warning does not block issuing.</Alert>}
      {value.inverter_phase === 'single' && Math.max(capacity || 0, total || 0, inverter || 0) > 5 && <Alert severity="warning">Single-phase configuration exceeds 5 kW. Verify the phase and applicable connection requirements.</Alert>}
      {settingsError && <Alert severity="warning">{settingsError}</Alert>}
      {equipmentIssue(value, true) && <Alert severity="error">{equipmentIssue(value, true)}</Alert>}
      <FormControlLabel control={<Checkbox checked={confirmed} disabled={!valid} onChange={event => onChange('equipment_confirmation', event.target.checked ? snapshot : null)} />} label="I confirm the entered system capacity, panel count/wattage and actual inverter capacity shown above." />
    </Stack>
  </Box>;
}
