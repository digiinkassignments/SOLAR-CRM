import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import CloseIcon from '@mui/icons-material/Close';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import QuotationGstControls from '../Quotations/QuotationGstControls';
import { invoiceMoney as money } from './invoiceDocumentHelpers';
import toast from 'react-hot-toast';

const parse = value => { try { return typeof value === 'string' ? JSON.parse(value) : value || []; } catch { return []; } };
const localDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const empty = () => ({ customer_type: '', customer_name: '', customer_phone: '', customer_email: '', customer_address: '', city: '', state: '', pincode: '',
  customer_gstin: '', system_capacity_kw: 3, system_type: 'On-Grid', panel_specs: '', inverter_specs: '', structure_type: '',
  base_amount: 0, installation_amount: 0, discount_amount: 0, subsidy_amount: 0, gst_mode: 'solar_composite', gst_rate: 18,
  invoice_date: localDate(), due_date: '', notes: '', terms_and_conditions: '', line_items: [] });

export default function InvoiceEditor({ open, onClose, quotationData = null, draftInvoice = null, replacesInvoice = null, onInvoiceCreated }) {
  const { user } = useAuth();
  const [form, setForm] = useState(empty);
  const [override, setOverride] = useState(false), [overrideValue, setOverrideValue] = useState(true), [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState('');
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [result, setResult] = useState({ key: '', data: null, error: '' });
  useEffect(() => {
    if (!open) return;
    const source = draftInvoice || replacesInvoice;
    const q = quotationData;
    const initial = source ? { ...empty(), ...source, invoice_date: localDate(), due_date: String(source.due_date || '').slice(0,10), line_items: parse(source.line_items) }
      : q ? { ...empty(), ...q, quotation_id: q.id, quotation_revision_number: q.revision_number || 1,
        customer_type: q.customer_type || '', base_amount: q.base_price || 0, installation_amount: q.structure_installation_cost || 0,
        line_items: parse(q.line_items_json), panel_specs: [q.panel_brand, q.panel_type].filter(Boolean).join(' '),
        inverter_specs: [q.inverter_brand, q.inverter_capacity_kw ? `${q.inverter_capacity_kw} kW` : ''].filter(Boolean).join(' '), invoice_date: localDate() }
      : empty();
    if (source?.invoice_date && draftInvoice) initial.invoice_date = String(source.invoice_date).slice(0,10);
    setForm(initial); setOverride(false); setReason(''); setFailure(''); setRequestKey(crypto.randomUUID()); setResult({ key: '', data: null, error: '' });
  }, [open, quotationData, draftInvoice, replacesInvoice]);
  const input = { ...form, invoice_id: draftInvoice?.id, expected_version: draftInvoice?.billing_version,
    replaces_invoice_id: replacesInvoice?.id,
    ...(override ? { gst_override: overrideValue, gst_override_reason: reason } : {}) };
  // Do not echo stored/forged tax flags as an override. The server resolves the policy.
  for (const field of ['id','gst_applicable','status','invoice_number','public_token','created_at','updated_at','company','payments','billing_version']) delete input[field];
  const key = JSON.stringify(input);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(async () => {
      try { const response = await api.post('/invoices/gst-preview', JSON.parse(key)); if (active) setResult({ key, data: response.data.data, error: '' }); }
      catch (e) { if (active) setResult({ key, data: null, error: e.response?.data?.message || 'Could not calculate invoice. Retry after refreshing.' }); }
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [open, key]);
  const preview = { data: result.key === key ? result.data : null, pending: result.key !== key, error: result.key === key ? result.error : '' };
  const charged = preview.data?.policy?.gst_applicable ?? (form.gst_mode !== 'none');
  const change = (field, value) => setForm(previous => ({ ...previous, [field]: value }));
  const lineChange = (index, field, value) => setForm(previous => ({ ...previous, line_items: previous.line_items.map((line, i) => i === index ? { ...line, [field]: value } : line) }));
  const field = (name, label, options = {}) => <TextField fullWidth size="small" label={label} value={form[name] ?? ''} disabled={!!quotationData && !draftInvoice && !['customer_gstin','invoice_date','due_date','notes','terms_and_conditions'].includes(name)} onChange={e => change(name, e.target.value)} {...options} />;
  async function save(issue) {
    setBusy(true); setFailure('');
    try {
      let response;
      if (draftInvoice) response = issue ? await api.post(`/invoices/${draftInvoice.id}/issue`, input) : await api.patch(`/invoices/${draftInvoice.id}`, input);
      else response = await api.post('/invoices', { ...input, request_key: requestKey, status: issue ? 'Issued' : 'Draft' });
      toast.success(issue ? 'Invoice issued.' : 'Draft saved.'); onInvoiceCreated?.(response.data.data); onClose();
    } catch (e) { setFailure(e.response?.data?.message || 'Could not save invoice. Refresh and retry.'); }
    finally { setBusy(false); }
  }
  const ready = !busy && !preview.pending && !!preview.data && !preview.error;
  return <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="md" slotProps={{ paper: { sx: { borderRadius: '16px', width: 'calc(100% - 24px)', maxWidth: '1000px !important', m:1.5, maxHeight: 'calc(100dvh - 24px)', '& .MuiTextField-root .MuiInputBase-root':{fontSize:'0.83rem',borderRadius:'8px'}, '& .MuiInputLabel-root':{fontSize:'0.82rem'}, '& .MuiButton-root':{textTransform:'none',border:'1px solid #CBD5E1',borderRadius:'8px',fontWeight:700}, '& .MuiButton-contained':{borderColor:'#0F172A',bgcolor:'#0F172A'}, '& .MuiFormHelperText-root':{fontSize:'0.7rem'} } } }}>
    <DialogTitle sx={{ borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <Stack direction="row" spacing={1.25} alignItems="center"><Box sx={{display:'grid',placeItems:'center',width:40,height:40,bgcolor:'#EFF6FF',color:'#0369A1',borderRadius:'10px'}}><ReceiptLongIcon/></Box><Box><Typography component="span" sx={{fontSize:'1.1rem',fontWeight:800}}>{draftInvoice ? 'Edit invoice draft' : replacesInvoice ? 'Replacement invoice' : quotationData ? 'Convert quotation to invoice' : 'Create invoice'}</Typography>
        <Typography variant="body2" color="text.secondary">{draftInvoice?.invoice_number || 'Customer details, solar system and billing summary'}</Typography></Box></Stack>
      <IconButton sx={{border:"1px solid #E2E8F0",borderRadius:"8px",width:34,height:34}} aria-label="Close invoice editor" disabled={busy} onClick={onClose}><CloseIcon /></IconButton>
    </DialogTitle>
    <DialogContent sx={{p:{xs:1.5,sm:2.5},pt:'20px !important',bgcolor:'#F8FAFC'}}><Stack spacing={2}>
      {failure && <Alert severity="error">{failure}</Alert>}
      {quotationData && !draftInvoice && <Alert severity="info">Prices and GST treatment are inherited from the saved quotation. Save a draft first to change customer type or pricing.</Alert>}
      {replacesInvoice && <Alert severity="warning">Replaces {replacesInvoice.invoice_number}. The original invoice and receipts remain in the audit history. A credit note does not record a cash refund.</Alert>}
      <Box sx={{p:{xs:1.5,sm:2},bgcolor:'white',border:'1px solid #E2E8F0',borderRadius:'12px'}}><Stack direction="row" alignItems="center" spacing={1} sx={{mb:2}}><PersonOutlineIcon sx={{color:'#0369A1',fontSize:20}}/><Typography sx={{fontSize:'0.92rem',fontWeight:800}}>Customer & installation</Typography></Stack>
      <Grid container spacing={2}>
        <Grid size={{ xs:12, sm:6 }}>{field('customer_name', 'Customer name', { required: true, disabled: !!quotationData && !draftInvoice })}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('customer_phone', 'Phone number', { required: true, disabled: !!quotationData && !draftInvoice })}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('customer_email', 'Email')}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('city', 'City')}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('state', 'State')}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('pincode', 'PIN code')}</Grid>
        <Grid size={12}>{field('customer_address', 'Installation address', { multiline: true, minRows: 2 })}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('system_capacity_kw', 'Capacity (kW)', { type: 'number' })}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('system_type', 'System type', { select: true, children: ['On-Grid','Off-Grid','Hybrid'].map(v => <MenuItem key={v} value={v}>{v}</MenuItem>) })}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('panel_specs', 'Panel details')}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('inverter_specs', 'Inverter details')}</Grid>
      </Grid>
      </Box><Box sx={{p:{xs:1.5,sm:2},bgcolor:"white",border:"1px solid #E2E8F0",borderRadius:"12px"}}><QuotationGstControls customerType={form.customer_type} onType={v => setForm(previous => ({...previous, customer_type:v, gst_mode: previous.gst_mode === 'none' ? 'solar_composite' : previous.gst_mode}))} mode={form.gst_mode} onMode={v => { if (!quotationData || draftInvoice) change('gst_mode',v); }} preview={preview}
        documentLabel="invoice" lockedMessage="Quotation treatment is inherited. Save an invoice draft to change customer type." methodLocked={!!quotationData && !draftInvoice}
        isAdmin={Number(user?.role_id) === 1 && !(quotationData && !draftInvoice)} issued={!!quotationData?.customer_type && !draftInvoice}
        override={override} onOverride={setOverride} overrideValue={overrideValue} onOverrideValue={setOverrideValue} reason={reason} onReason={setReason} />
      {charged && field('customer_gstin','Customer GSTIN')}
      </Box><Box sx={{p:{xs:1.5,sm:2},bgcolor:"white",border:"1px solid #E2E8F0",borderRadius:"12px"}}><Stack direction="row" spacing={1} alignItems="center" sx={{mb:2}}><PaymentsOutlinedIcon sx={{fontSize:20,color:"#15803D"}}/><Typography sx={{fontSize:"0.92rem",fontWeight:800}}>Price & items</Typography></Stack><Stack spacing={2}>
      {form.line_items.length > 0 ? form.line_items.map((line,index) => <Box key={index} sx={{ p: 2, bgcolor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 2 }}><Grid container spacing={1.5}>
        <Grid size={{ xs:12, sm:6 }}><TextField fullWidth size="small" label="Item" value={line.name || ''} onChange={e => lineChange(index,'name',e.target.value)} disabled={!!quotationData && !draftInvoice} /></Grid>
        <Grid size={{ xs:6, sm:2 }}><TextField fullWidth size="small" label="Quantity" type="number" value={line.quantity} onChange={e => lineChange(index,'quantity',e.target.value)} disabled={!!quotationData && !draftInvoice} /></Grid>
        <Grid size={{ xs:6, sm:4 }}><TextField fullWidth size="small" label="Unit price (₹)" type="number" value={line.unit_price} onChange={e => lineChange(index,'unit_price',e.target.value)} disabled={!!quotationData && !draftInvoice} /></Grid>
        {charged && form.gst_mode === 'itemised' && <Grid size={6}><TextField fullWidth size="small" label="GST %" type="number" value={line.gst_rate ?? 0} onChange={e => lineChange(index,'gst_rate',e.target.value)} disabled={!!quotationData && !draftInvoice} /></Grid>}
      </Grid></Box>) : <Grid container spacing={2}>
        <Grid size={{ xs:12, sm:6 }}>{field('base_amount','System price (₹)',{ type:'number', disabled: !!quotationData && !draftInvoice })}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('installation_amount','Installation price (₹)',{ type:'number', disabled: !!quotationData && !draftInvoice })}</Grid>
      </Grid>}
      <Grid container spacing={2}>
        <Grid size={{ xs:12, sm:6 }}>{field('discount_amount','Discount (₹)',{type:'number', disabled: !!quotationData && !draftInvoice})}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('subsidy_amount','Estimated subsidy (₹)',{type:'number',helperText:'Information only. Does not reduce the invoice total.', disabled: !!quotationData && !draftInvoice})}</Grid>
        {charged && form.gst_mode === 'itemised' && !form.line_items.length && <Grid size={6}>{field('gst_rate','GST rate (%)',{type:'number'})}</Grid>}
        <Grid size={{ xs:12, sm:6 }}>{field('invoice_date','Invoice date',{type:'date',slotProps:{inputLabel:{shrink:true}}})}</Grid>
        <Grid size={{ xs:12, sm:6 }}>{field('due_date','Due date',{type:'date',slotProps:{inputLabel:{shrink:true}}})}</Grid>
        <Grid size={12}>{field('notes','Notes',{multiline:true,minRows:2})}</Grid>
        <Grid size={12}>{field('terms_and_conditions','Terms & conditions',{multiline:true,minRows:2})}</Grid>
      </Grid>
      </Stack></Box>{preview.data && <Box sx={{ p:2.5, bgcolor:'#f0f9ff', border:'1px solid #bae6fd', borderRadius:2 }}>
        <Typography variant="body2">{preview.data.document_type} · {preview.data.customer_type}</Typography>
        {charged && <Typography variant="body2" sx={{my:1}}>Taxable value {money(preview.data.taxable_amount)} · GST {money(preview.data.gst_amount)}</Typography>}
        <Stack direction="row" justifyContent="space-between" alignItems="center"><Typography fontWeight={700}>Invoice total payable</Typography><Typography variant="h5" fontWeight={800}>{money(preview.data.net_payable_amount)}</Typography></Stack>
        <Typography variant="caption">Drafts remain editable. Issued invoices are final; corrections require a credit note and a replacement.</Typography>
      </Box>}
    </Stack></DialogContent>
    <DialogActions sx={{ p:2, borderTop:'1px solid #e2e8f0', display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:1, '& .MuiButton-root':{minWidth:0,minHeight:36,px:1,fontSize:'0.78rem',ml:'0 !important'} }}><Button variant="outlined" disabled={busy} onClick={onClose}>Cancel</Button>
      <Button disabled={!ready} variant="outlined" onClick={() => save(false)}>Save draft</Button>
      <Button disabled={!ready} variant="contained" onClick={() => save(true)}>{busy ? <CircularProgress size={20} /> : 'Issue invoice'}</Button>
    </DialogActions>
  </Dialog>;
}
