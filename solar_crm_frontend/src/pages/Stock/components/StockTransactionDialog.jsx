import {stockReferenceFields, clearStockReferenceFields} from './stockReferenceFields';
import IssueLotSelect from './IssueLotSelect';
import {IssueLines} from './StockLots';
import { useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, MenuItem, Box, Stack, Typography, Alert, Chip, Divider } from '@mui/material';
import api from '../../../api/axios';
import StockCustomerSelect from './StockCustomerSelect';
const labels = {
  item_id: 'Item',
  transaction_type: 'Type',
  quantity: 'Quantity',
  unit_price: 'Unit cost',
  total_value:'Total cost',
  issue_lot_key:'Issue from',
  reference_type: 'Reference type',
  reference_number: 'Project / Lead Code',
  vendor_name: 'Vendor / Supplier Name',
  vendor_invoice: 'Vendor Invoice / Bill No',
  customer_id: 'Customer / Site Name',
  notes: 'Remarks',
  created_at: 'Date and time'
};
const localDate = value => {
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
};
export default function StockTransactionDialog({
  transaction,
  canEdit,
  onClose,
  onSaved
}) {
  const [editing, setEditing] = useState(!!transaction.startEditing),
    [form, setForm] = useState({
      ...transaction,
      created_at: transaction.created_at_input || localDate(transaction.created_at),
      reason: ''
    }),
    [customer, setCustomer] = useState(transaction.customer_id ? {
      id: transaction.customer_id,
      customer_name: transaction.customer_name || 'Customer',
      mobile_number: ''
    } : null),
    [items, setItems] = useState([]),
    [history, setHistory] = useState([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get(`/stock/transactions/${transaction.id}/history`).then(r => setHistory(r.data.data)).catch(() => setError('Edit history could not load. Reopen to retry.'));
    if (canEdit) api.get('/stock/items', {
      params: {
        limit: 1000
      }
    }).then(r => setItems(r.data.data || [])).catch(() => setError('Items could not load. Reopen to retry.'));
  }, [transaction.id, canEdit]);
  const referenceFields = stockReferenceFields(form.transaction_type, form.reference_type);
  const field = (key, type = 'text', options) => <TextField fullWidth size="small" label={labels[key]} type={type} select={!!options} value={form[key] ?? ''} onChange={e => {
    const next = clearStockReferenceFields({...form, [key]: e.target.value,
      ...(key === 'item_id' || key === 'transaction_type' ? {issue_lot_key:null} : {})}, key === 'transaction_type' ? e.target.value : form.transaction_type);
    if (!stockReferenceFields(next.transaction_type, next.reference_type).customer) setCustomer(null);
    setForm(next);
  }} slotProps={type === 'datetime-local' ? {
    inputLabel: {
      shrink: true
    },
    htmlInput: {
      step: 1
    }
  } : type === 'number' ? {
    htmlInput: {
      min: 0,
      step: key === 'quantity' ? 1 : .01
    }
  } : undefined}>{options?.map(([v, label]) => <MenuItem key={v} value={v}>{label}</MenuItem>)}</TextField>;
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api.put(`/stock/transactions/${transaction.id}`, {
        ...clearStockReferenceFields({...form, customer_id: customer?.id || null}, form.transaction_type)
      });
      onSaved();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not save changes. Please retry.');
    } finally {
      setBusy(false);
    }
  };
  return <Dialog open fullWidth maxWidth="sm" onClose={() => !busy && onClose()} slotProps={{
    paper: {
      sx: {
        borderRadius: 3,
        backgroundColor: "#FFFFFF",
        backgroundImage: "none"
      }
    }
  }}><DialogTitle sx={{
      fontWeight: 800
    }}>{editing ? 'Edit transaction' : 'Transaction details'}</DialogTitle><DialogContent dividers><Stack sx={{gap:2}}>
 <Box><Typography fontWeight={800}>{transaction.transaction_number}</Typography><Typography variant="caption" color="text.secondary">Created by {transaction.created_by_name || 'Staff'} | Transaction number and creator are fixed.</Typography></Box>
 {error && <Alert severity="error">{error}</Alert>}
 {editing ? <><Alert severity="info">Corrections update stock history and valuation. Use quantity 0 to cancel the effect of an entry.</Alert><Box sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              sm: '1fr 1fr'
            },
            gap: 2
          }}>
 {field('item_id', 'text', items.map(i => [i.id, `${i.item_code} | ${i.name}`]))}{field('transaction_type', 'text', [['IN', 'Stock IN'], ['OUT', 'Stock OUT']])}{field('quantity', 'number')}{form.transaction_type==='IN'?field('unit_price','number'):<TextField size='small' label='Unit cost (calculated from lots)' value={form.unit_price??''} disabled/>}{form.transaction_type==='OUT'&&<IssueLotSelect editing itemId={form.item_id} value={form.issue_lot_key} quantity={form.quantity} onChange={value=>setForm(p=>({...p,issue_lot_key:value}))} />}{field('reference_type', 'text', ['PURCHASE', 'LEAD', 'PROJECT', 'ADJUSTMENT', 'RETURN', 'DAMAGE'].map(v => [v, v]))}{field('created_at', 'datetime-local')}{referenceFields.vendor && <>{field('vendor_name')}{field('vendor_invoice')}</>}
 {referenceFields.customer && <><StockCustomerSelect value={customer} onChange={v => {
              setCustomer(v);
              setForm(p => ({
                ...p,
                reference_number: v?.project_code || ''
              }));
            }} />{field('reference_number')}</>}
 </Box><TextField size="small" label="Remarks" multiline minRows={2} value={form.notes || ''} onChange={e => setForm(p => ({
            ...p,
            notes: e.target.value
          }))} /></> : <>
 <Box sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              sm: '1fr 1fr'
            },
            gap: 2
          }}>{Object.entries(labels).map(([key, label]) => <Box key={key}><Typography variant="caption" color="text.secondary">{label}</Typography><Typography variant="body2" sx={{
                overflowWrap: 'anywhere'
              }}>{key === 'item_id' ? `${transaction.item_code} | ${transaction.item_name}` : key === 'customer_id' ? transaction.customer_name || 'Not recorded' : key === 'created_at' ? new Date(transaction.created_at).toLocaleString('en-IN') : key === 'issue_lot_key' ? transaction.issue_lot_key || 'Oldest first (FIFO)' : String(transaction[key] ?? 'Not recorded')}</Typography></Box>)}</Box><Typography>Stock: {transaction.quantity_before} to {transaction.quantity_after}</Typography>
 <IssueLines lines={transaction.issue_lines} /><Divider /><Typography fontWeight={800}>Edit history</Typography>{!history.length && <Typography variant="body2" color="text.secondary">No corrections recorded.</Typography>}{history.map(h => <Box key={h.id} sx={{
            p: 1.5,
            border: '1px solid #E2E8F0',
            borderRadius: 2
          }}><Typography variant="caption" color="text.secondary">{h.edited_by_name || 'Staff'} | {new Date(h.edited_at).toLocaleString('en-IN')}</Typography>{Object.entries(labels).filter(([key]) => String(h.before[key] ?? '') !== String(h.after[key] ?? '')).map(([key, label]) => <Typography key={key} variant="body2" sx={{
              overflowWrap: 'anywhere'
            }}>{label}: {String(h.before[key] ?? 'Not recorded')} to {String(h.after[key] ?? 'Not recorded')}</Typography>)}{h.reason && <Typography variant="body2" sx={{
              mt: 1
            }}>Note: {h.reason}</Typography>}</Box>)}
 </>}
 </Stack></DialogContent><DialogActions sx={{
      p: 2
    }}><Button disabled={busy} onClick={onClose}>Close</Button>{canEdit && !editing && <Button variant="contained" onClick={() => setEditing(true)}>Edit transaction</Button>}{editing && <Button variant="contained" disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save changes'}</Button>}</DialogActions></Dialog>;
}
