import { Alert, Box, Button, Checkbox, FormControlLabel, IconButton, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/Delete';
import { useEffect, useState } from 'react';
import api from '../../api/axios';

const sourceKeys = ['system_capacity_kw', 'system_type', 'panel_brand', 'panel_type', 'panel_model', 'panel_wattage_wp', 'panel_count', 'panel_dcr', 'inverter_brand', 'inverter_model', 'inverter_capacity_kw', 'inverter_phase', 'structure_type', 'structure_remarks'];
const numeric = new Set(['system_capacity_kw', 'panel_wattage_wp', 'panel_count', 'panel_dcr', 'inverter_capacity_kw']);
const line = (kind, equipment, specification = '', unit = '', quantity = '', make = '', standard = false) => ({ kind, equipment, specification, unit, quantity, make, hsn_code: '', include_in_pdf: true, standard_inclusion: standard });
export function seedBom(value) {
  const rows = [];
  if (value.structure_type || value.structure_remarks) rows.push(line('structure', 'Solar structure', [value.structure_type, value.structure_remarks].filter(Boolean).join('\n'), 'Set', 1));
  if (value.panel_brand || value.panel_model || value.panel_wattage_wp || value.panel_count || value.panel_type) {
    const total = Number(value.panel_count) * Number(value.panel_wattage_wp) / 1000;
    rows.push(line('panels', 'Solar modules', [value.panel_model, value.panel_type, value.panel_wattage_wp ? `${value.panel_wattage_wp} Wp` : '', total > 0 ? `Total ${Number(total.toFixed(3))} kWp` : '', value.panel_dcr === '1' || value.panel_dcr === 1 ? 'DCR: Yes' : value.panel_dcr === '0' || value.panel_dcr === 0 ? 'DCR: No' : ''].filter(Boolean).join('\n'), 'Nos', value.panel_count || '', value.panel_brand || ''));
  }
  if (value.inverter_brand || value.inverter_model || value.inverter_capacity_kw) rows.push(line('inverter', 'Solar PV inverter', [value.system_type, value.inverter_model, value.inverter_capacity_kw ? `${value.inverter_capacity_kw} kW` : '', value.inverter_phase ? `${value.inverter_phase === 'single' ? 'Single' : 'Three'} phase` : ''].filter(Boolean).join('\n'), 'Nos', 1, value.inverter_brand || ''));
  return rows;
}
export function bomRows(rows) {
  return rows.map(row => ({ ...Object.fromEntries(['kind', 'equipment', 'specification', 'unit', 'make', 'hsn_code'].map(name => [name, String(row[name] ?? '').trim()])), quantity: row.quantity === '' || row.quantity == null ? null : Number(row.quantity), include_in_pdf: Boolean(row.include_in_pdf), standard_inclusion: Boolean(row.standard_inclusion) }));
}
export function bomFingerprint(value, rows) {
  const source = Object.fromEntries(sourceKeys.map(key => [key, numeric.has(key) ? (value[key] === '' || value[key] == null ? null : Number(value[key])) : String(value[key] ?? '').trim()]));
  return JSON.stringify([source, bomRows(rows)]);
}
export function bomIssue(value, rows, confirmation, draft = false) {
  for (const row of bomRows(rows)) {
    if (row.quantity !== null && (!Number.isFinite(row.quantity) || row.quantity <= 0 || (['Nos', 'Set'].includes(row.unit) && !Number.isInteger(row.quantity)))) return 'BOM quantities must be positive; Nos and Set require whole numbers.';
    if (!row.include_in_pdf) continue;
    if (!row.equipment) return 'Enter an equipment name for every included BOM line.';
    const noteOnly = row.standard_inclusion && !row.unit && row.quantity === null && !row.make;
    if (!noteOnly && (!row.unit || row.quantity === null)) return 'Enter a unit and quantity, or keep standard inclusions without quantity and make.';
    if (row.kind === 'panels' && (row.unit !== 'Nos' || row.quantity !== Number(value.panel_count))) return 'Panel BOM must use Nos and match panel count. Update specifications or refresh BOM.';
    if (row.kind === 'structure' && !noteOnly && (!['Set', 'LS'].includes(row.unit) || row.quantity !== 1)) return 'Structure must use 1 Set or 1 LS.';
    if (row.kind === 'cables' && !noteOnly && !['Mtr', 'LS'].includes(row.unit)) return 'Cables require Mtr or LS.';
  }
  if (!draft && (!rows.some(row => row.include_in_pdf) || confirmation !== bomFingerprint(value, rows))) return 'Confirm the final BOM review before generating.';
  return '';
}

export default function QuotationBomReview({ value, rows, onChange, confirmation, onConfirm, hasGst = true }) {
  const [codes, setCodes] = useState({});
  const [settingsError, setSettingsError] = useState('');
  useEffect(() => {
    let active = true;
    api.get('/quotations/equipment-settings').then(response => { if (active) setCodes(response.data.data.hsn_approved ? response.data.data.hsn_codes : {}); })
      .catch(() => { if (active) setSettingsError('Approved classification settings could not be loaded. Reopen this review to retry.'); });
    return () => { active = false; };
  }, []);
  const current = rows ?? seedBom(value);
  const change = (index, key, input) => onChange(current.map((row, i) => i === index ? { ...row, [key]: input } : row));
  const error = bomIssue(value, current, confirmation, true);
  const total = Number(value.panel_count) * Number(value.panel_wattage_wp) / 1000;
  const fingerprint = bomFingerprint(value, current);
  const standards = [['cables', 'DC & AC cables'], ['boxes', 'ACDB / DCDB'], ['earthing', 'Earthing & lightning protection'], ['meters', 'Meters & signage']];
  return <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2.5 }, borderRadius: 2, my: 2 }}><Stack spacing={2}>
    <Typography variant="h6" fontWeight={800}>BOM review — equipment scope</Typography>
    <Alert severity="info">Turnkey price stays in the pricing section. Review exactly which equipment lines should appear in the PDF.</Alert>
    <Typography variant="body2">Entered capacity {value.system_capacity_kw || '—'} kW. Panels {value.panel_count || '—'} × {value.panel_wattage_wp || '—'} Wp = {Number.isFinite(total) && total > 0 ? Number(total.toFixed(3)) : '—'} kWp. Inverter {value.inverter_capacity_kw || '—'} kW.</Typography>
    <Stack direction={{ xs: 'column', sm: 'row' }} useFlexGap flexWrap="wrap" gap={1} sx={{ '& > .MuiButton-root': { width: { xs: '100%', sm: 'auto' }, flexShrink: 0 } }}>
      <Button variant="outlined" onClick={() => onChange([...current, line('other', '')])}>Add equipment line</Button>
      <Button variant="outlined" onClick={() => onChange([...current, ...standards.filter(([kind]) => !current.some(row => row.kind === kind)).map(([kind, text]) => line(kind, text, 'Included', '', '', '', true))])}>Add standard inclusions</Button>
      {hasGst && <Button onClick={() => onChange(current.map(row => ({ ...row, hsn_code: codes[row.kind] || '' })))}>Apply approved HSN/SAC codes</Button>}
      <Button onClick={() => {
        const seeded = seedBom(value);
        onChange([...seeded, ...current.filter(row => !['structure', 'panels', 'inverter'].includes(row.kind))]);
      }}>Refresh equipment from specifications</Button>
    </Stack>
    {settingsError && <Alert severity="warning">{settingsError}</Alert>}
    <Typography variant="caption" color="text.secondary">HSN/SAC comes from the company-approved Settings configuration. Missing codes stay blank. It does not change the turnkey price or equipment quantities.</Typography>
    <Typography variant="caption" color="text.secondary">Refresh replaces the structure, panel and inverter rows with the current specifications; other lines remain. Standard inclusions start without quantities or makes.</Typography>
    <Box sx={{ overflowX: 'auto' }}><Table size="small" sx={{ minWidth: 850 }}>
      <TableHead><TableRow>{['#', 'Equipment', 'Specification', 'Unit', 'Quantity', 'Make', ...(hasGst ? ['HSN/SAC'] : []), 'Include in PDF', ''].map((text, i) => <TableCell key={i}>{text}</TableCell>)}</TableRow></TableHead>
      <TableBody>{current.map((row, index) => <TableRow key={index} sx={{ opacity: row.include_in_pdf ? 1 : 0.6 }}>
        <TableCell>{index + 1}</TableCell>
        {['equipment', 'specification'].map(key => <TableCell key={key}>
          {key === 'equipment' && <TextField select fullWidth size="small" label="Category" value={row.kind} onChange={event => change(index, 'kind', event.target.value)} sx={{ mb: 1 }}>{['structure', 'panels', 'inverter', 'cables', 'boxes', 'earthing', 'meters', 'installation', 'other'].map(kind => <MenuItem key={kind} value={kind}>{kind}</MenuItem>)}</TextField>}
          <TextField size="small" multiline minRows={key === 'specification' ? 2 : 1} value={row[key]} onChange={event => change(index, key, event.target.value)} slotProps={{ htmlInput: { 'aria-label': `Line ${index + 1} ${key}`, maxLength: key === 'specification' ? 4000 : 255 } }} sx={{ minWidth: key === 'specification' ? 200 : 140 }} />
        </TableCell>)}
        <TableCell><TextField select size="small" value={row.unit} onChange={event => change(index, 'unit', event.target.value)} inputProps={{ 'aria-label': `Line ${index + 1} unit` }} sx={{ minWidth: 85 }}><MenuItem value="">—</MenuItem>{['Nos', 'Set', 'Mtr', 'LS', 'kW'].map(unit => <MenuItem key={unit} value={unit}>{unit}</MenuItem>)}</TextField></TableCell>
        <TableCell><TextField type="number" size="small" value={row.quantity ?? ''} onChange={event => change(index, 'quantity', event.target.value)} slotProps={{ htmlInput: { min: 0.001, step: ['Nos', 'Set'].includes(row.unit) ? 1 : 0.001, 'aria-label': `Line ${index + 1} quantity` } }} sx={{ width: 100 }} /></TableCell>
        <TableCell><TextField size="small" value={row.make} onChange={event => change(index, 'make', event.target.value)} slotProps={{ htmlInput: { maxLength: 255, 'aria-label': `Line ${index + 1} make` } }} sx={{ minWidth: 120 }} /></TableCell>
        {hasGst && <TableCell><Typography variant="body2">{row.hsn_code || '—'}</Typography></TableCell>}
        <TableCell><Checkbox checked={row.include_in_pdf} onChange={event => change(index, 'include_in_pdf', event.target.checked)} slotProps={{ input: { 'aria-label': `Include line ${index + 1} in PDF` } }} /></TableCell>
        <TableCell><IconButton aria-label={`Remove line ${index + 1}`} onClick={() => onChange(current.filter((_, i) => i !== index))}><DeleteOutlineIcon /></IconButton></TableCell>
      </TableRow>)}</TableBody>
    </Table></Box>
    {!current.length && <Alert severity="info">No equipment lines yet. Fill specifications or add a line.</Alert>}
    {error && <Alert severity="error">{error}</Alert>}
    <FormControlLabel control={<Checkbox checked={confirmation === fingerprint} disabled={Boolean(error) || !current.some(row => row.include_in_pdf)} onChange={event => { onChange(current); onConfirm(event.target.checked ? fingerprint : null); }} />} label="I have reviewed and approve this final equipment list for the quotation PDF." />
  </Stack></Paper>;
}
