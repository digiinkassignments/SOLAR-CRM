import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import EngineeringOutlined from '@mui/icons-material/EngineeringOutlined';
import api from '../../api/axios';
const stages = ['Order Closed', 'DISCOM Application', 'Pre-Install Inspection', 'Procurement', 'Installation In Progress', 'Commissioning'];
const todayIST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export default function CreateProjectFromCustomerModal({ open, customer, bulkIds = [], onClose, onSuccess }) {
  const bulk = bulkIds.length > 0 && !customer, today = todayIST();
  const [capacity, setCapacity] = useState(''), [stage, setStage] = useState('Order Closed'), [orderDate, setOrderDate] = useState(today);
  const [saving, setSaving] = useState(false), [error, setError] = useState(''), [failures, setFailures] = useState([]);
  useEffect(() => { if (open) { setError(''); setFailures([]); setStage('Order Closed'); setOrderDate(today); setCapacity(customer?.plant_size_kw || customer?.system_capacity_kw || ''); } }, [open, customer, today]);
  async function save() {
    if ((!bulk || capacity !== '') && (!Number.isFinite(Number(capacity)) || Number(capacity) <= 0)) { setError('Enter a positive system capacity.'); return; }
    if (!orderDate || orderDate > today) { setError('Choose an order date up to today.'); return; }
    setSaving(true); setError(''); setFailures([]);
    try {
      const payload = { ...(capacity !== '' ? { system_capacity_kw: Number(capacity) } : {}), current_stage: stage, order_date: orderDate };
      const response = await api.post(bulk ? '/customers/bulk-convert-to-project' : `/customers/${customer.id}/convert-to-project`, bulk ? { ...payload, customer_ids: bulkIds } : payload);
      if (!response.data?.success) throw new Error(response.data?.message || 'Project creation failed.');
      onSuccess?.(response.data, bulk);
      if (bulk && response.data.data?.errors?.length) { setFailures(response.data.data.errors); setError(response.data.message); }
      else onClose?.();
    } catch (e) { setError(e.response?.data?.message || e.message || 'Project could not be created.'); }
    finally { setSaving(false); }
  }
  return <Dialog open={open} onClose={() => !saving && onClose?.()} fullWidth maxWidth="sm" aria-labelledby="customer-project-title">
    <DialogTitle component="div"><Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}><Box sx={{ p: 1, bgcolor: '#FFF1E8', color: '#C2410C', borderRadius: 2, display: 'flex' }}><EngineeringOutlined /></Box><Box sx={{ flex: 1 }}><Typography id="customer-project-title" component="h2" sx={{ fontWeight: 800, fontSize: 18 }}>{bulk ? `Convert ${bulkIds.length} customers to projects` : 'Convert customer to project'}</Typography><Typography sx={{ fontSize: 12, color: 'text.secondary', mt: .5 }}>Use the saved customer details and project capacity.</Typography></Box><IconButton aria-label="Close project conversion" disabled={saving} onClick={onClose}><CloseOutlined /></IconButton></Stack></DialogTitle>
    <DialogContent><Stack sx={{ gap: 2 }}>{error && <Alert severity="error">{error}{failures.slice(0, 10).map(row => <Typography key={row.customer_id} sx={{ fontSize: 12, mt: .5 }}>Customer #{row.customer_id}: {row.message}</Typography>)}</Alert>}
      {customer && <Box sx={{ p: 1.5, border: '1px solid #E2E8F0', bgcolor: '#F8FAFC', borderRadius: 2 }}><Typography sx={{ fontWeight: 700 }}>{customer.customer_name}</Typography><Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{customer.customer_code} · {customer.mobile_number}</Typography></Box>}
      {bulk && <Alert severity="info" sx={{ fontSize: 12 }}>Leave capacity blank to use each customer's saved plant size. A value entered here applies to all selected customers. Existing projects are skipped.</Alert>}
      <TextField autoFocus fullWidth type="number" label={bulk ? 'Capacity override (kW, optional)' : 'System capacity (kW)'} required={!bulk} value={capacity} disabled={saving} onChange={e => setCapacity(e.target.value)} slotProps={{ htmlInput: { min: .01, step: 'any' } }} />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}><TextField select fullWidth label="Initial project stage" value={stage} disabled={saving} onChange={e => setStage(e.target.value)}>{stages.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField><TextField fullWidth required type="date" label="Order date · IST" value={orderDate} disabled={saving} onChange={e => setOrderDate(e.target.value)} slotProps={{ htmlInput: { max: today }, inputLabel: { shrink: true } }} /></Box>
    </Stack></DialogContent><DialogActions><Button variant="outlined" disabled={saving} onClick={onClose}>Cancel</Button><Button variant="contained" disabled={saving || (bulk && bulkIds.length > 100)} onClick={save}>{saving ? 'Creating…' : bulk ? 'Create projects' : 'Create project'}</Button></DialogActions>
  </Dialog>;
}
