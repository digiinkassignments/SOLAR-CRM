import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import api from '../../api/axios';

const PROJECT_STAGES = [
  'Order Closed',
  'Pre-Install Inspection',
  'Material Dispatch',
  'Installation',
  'Net Metering',
  'Commissioning',
  'Handover',
];

export default function CreateProjectFromCustomerModal({
  open,
  customer,
  bulkIds = [],
  onClose,
  onSuccess,
}) {
  const isBulk = bulkIds.length > 0 && !customer;
  const today = new Date().toISOString().slice(0, 10);

  const [capacity, setCapacity] = useState('');
  const [stage, setStage] = useState('Order Closed');
  const [orderDate, setOrderDate] = useState(today);
  const [contractValue, setContractValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setStage('Order Closed');
    setOrderDate(today);
    if (customer) {
      setCapacity(customer.plant_size_kw || customer.system_capacity_kw || '');
      setContractValue(customer.total_amount || customer.contract_value || '');
    } else {
      setCapacity('');
      setContractValue('');
    }
  }, [open, customer, today]);

  async function handleSubmit() {
    const capNum = Number(capacity);
    if (!Number.isFinite(capNum) || capNum <= 0) {
      setError('System capacity (kW) must be greater than 0.');
      return;
    }
    if (!orderDate || orderDate > today) {
      setError('Order date is required and cannot be in the future.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = {
        system_capacity_kw: capNum,
        current_stage: stage,
        order_date: orderDate,
        contract_value: contractValue ? Number(contractValue) : undefined,
      };

      if (isBulk) {
        const res = await api.post('/customers/bulk-convert-to-project', {
          ...payload,
          customer_ids: bulkIds,
        });
        onSuccess?.(res.data, true);
      } else {
        const res = await api.post(`/customers/${customer.id}/convert-to-project`, payload);
        onSuccess?.(res.data, false);
      }
      onClose?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create project.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: '12px' } }}>
      <DialogTitle sx={{ fontWeight: 800, fontSize: '1.05rem', pb: 1 }}>
        {isBulk ? `Create Projects (${bulkIds.length} customers)` : 'Create Project from Customer'}
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}

          {!isBulk && customer && (
            <Box sx={{ p: 1.5, borderRadius: '8px', bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
              <Grid container spacing={1}>
                <Grid item xs={6}>
                  <Typography sx={{ fontSize: '0.72rem', color: '#64748B' }}>Customer</Typography>
                  <Typography sx={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A' }}>
                    {customer.customer_name}
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography sx={{ fontSize: '0.72rem', color: '#64748B' }}>Phone</Typography>
                  <Typography sx={{ fontSize: '0.84rem', fontWeight: 600, color: '#0F172A' }}>
                    {customer.mobile_number || '—'}
                  </Typography>
                </Grid>
                <Grid item xs={12}>
                  <Typography sx={{ fontSize: '0.72rem', color: '#64748B' }}>Address</Typography>
                  <Typography sx={{ fontSize: '0.8rem', color: '#334155' }}>
                    {[customer.address, customer.city, customer.state, customer.pincode].filter(Boolean).join(', ') || '—'}
                  </Typography>
                </Grid>
              </Grid>
            </Box>
          )}

          <Grid container spacing={1.5}>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="System capacity (kW) *"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                inputProps={{ min: 0.1, step: 0.1 }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                select
                size="small"
                label="Current stage"
                value={stage}
                onChange={(e) => setStage(e.target.value)}
              >
                {PROJECT_STAGES.map((s) => (
                  <MenuItem key={s} value={s}>
                    {s}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label="Order date *"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                inputProps={{ max: today }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Contract value (₹)"
                value={contractValue}
                onChange={(e) => setContractValue(e.target.value)}
              />
            </Grid>
          </Grid>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} sx={{ textTransform: 'none', fontWeight: 700, color: '#475569' }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={saving}
          onClick={handleSubmit}
          sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#0F172A' }}
        >
          {saving ? 'Creating...' : isBulk ? 'Create Projects' : 'Create Project'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
