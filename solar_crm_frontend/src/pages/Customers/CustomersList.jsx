import CreateProjectFromCustomerModal from "./CreateProjectFromCustomerModal";
import CustomerIcon from './CustomerIcon';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Collapse,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Menu,
  Pagination,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from '@mui/material';
import {
  PeopleAltOutlined,
  HomeOutlined,
  StorefrontOutlined,
  FactoryOutlined,
  DownloadOutlined,
  MoreVert,
  Refresh,
  FilterListOutlined,
  RestartAltOutlined,
  PersonAddOutlined,
  UploadFileOutlined,
  CallOutlined,
  WhatsApp,
  ContentCopyOutlined,
  AccountBalanceWalletOutlined,
  KeyboardReturnOutlined,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { portalRole, workspacePrefix } from '../../utils/portalRoles';
import CustomerWorkspace from './CustomerWorkspace';
import AddCustomerModal from './AddCustomerModal';
import ImportCustomersDialog from './ImportCustomersDialog';
import CustomerRecycleDialog from './CustomerRecycleDialog';
import CustomerDeleteDialog from './CustomerDeleteDialog';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import CustomerCollectionsDrawer, { CollectionActionDialog } from './CustomerCollectionsDrawer';
import { currency } from './customerMoney';

const balances = [
  ['', 'All balances'],
  ['outstanding', 'Outstanding to receive'],
  ['refund', 'Refund due'],
  ['settled', 'Settled'],
];
const dueOptions = [
  ['', 'Any due date'],
  ['overdue', 'Overdue (excluding fully loan-awaited)'],
  ['today', 'Due today'],
  ['7', 'Due in 7 days'],
  ['15', 'Due within 15 days'],
  ['30', 'Due within 30 days'],
  ['custom', 'Custom date range'],
  ['none', 'No due date set'],
];
const defaultData = {
  rows: [],
  totals: {},
  cards: {},
  pages: 1,
  options: { owners: [], sources: [], stages: [] },
};
const labelFor = (key, value) =>
  ({
    search: `Search: ${value}`,
    requirement: value,
    balance: balances.find(([v]) => v === value)?.[1],
    due: dueOptions.find(([v]) => v === value)?.[1],
    age: `Overdue: ${value} days`,
    min: `Min: ${currency(Number(value))}`,
    max: `Max: ${currency(Number(value))}`,
    from: `From ${value}`,
    to: `To ${value}`,
    followup: value,
    loan: `Loan: ${value}`,
    owner: `Owner #${value}`,
    source: `Source: ${value}`,
    stage: value,
    created_from: `Created from: ${value}`,
    created_to: `Created until: ${value}`,
    customer_status: `Status: ${value}`,
    scope: value === "mine" ? "My Customers" : value === "team" ? "Team Customers" : "All Customers",
  })[key];
const download = (blob) => {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = 'customer-collections.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const whatsapp = (c) =>
  `https://wa.me/${String(c.mobile_number || '')
    .replace(/\D/g, '')
    .replace(
      /^(\d{10})$/,
      '91$1'
    )}?text=${encodeURIComponent(`Hello ${c.customer_name}, ${c.ledger.refund_due ? `your refund of ${currency(c.ledger.refund_due)} is pending. We will update you on its payment.` : `this is a reminder for your outstanding payment of ${currency(c.ledger.balance_due)}. Please share your payment update.`}`)}`;

export default function CustomersList() {
  const { user } = useAuth(),
    navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const query = params.toString(),
    filters = Object.fromEntries(params);
  const [data, setData] = useState(defaultData),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const [search, setSearch] = useState(params.get('search') || ''),
    [selected, setSelected] = useState([]);
  const [view, setView] = useState('cards');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [customerMenu, setCustomerMenu] = useState(null);
  const resetFilters = () => { const next = new URLSearchParams(); ['scope', 'requirement'].forEach(k => { if (params.get(k)) next.set(k, params.get(k)); }); setParams(next); setSearch(''); };
  const [deleteCustomer, setDeleteCustomer] = useState(null);
  const [add, setAdd] = useState(false),
    [importing, setImporting] = useState(false),
    [recycle, setRecycle] = useState(false);
  const [drawer, setDrawer] = useState(null),
    [action, setAction] = useState(null),
    [bulkOwner, setBulkOwner] = useState(''),
    [reminders, setReminders] = useState(null),
    [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const role = Number(user?.role_id),
    canRecord = role === 1 || portalRole(user) === 'finance';
  const canEdit = [1, 2].includes(role) || portalRole(user) === 'finance';
  const canConvert = [1, 2].includes(role);
  const [conversion, setConversion] = useState(null);
  const converted = response => { toast.success(response.message || 'Project created.'); if (response.data?.created) { const done = [...response.data.created, ...response.data.skipped].map(r => Number(r.customer_id)); setSelected(ids => ids.filter(id => !done.includes(Number(id)))); } load(); };
  const setFilter = (key, value) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      value ? next.set(key, value) : next.delete(key);
      next.delete('page');
      return next;
    });
  useEffect(() => {
    setSearch(params.get('search') || '');
  }, [query]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search !== (params.get('search') || '')) setFilter('search', search.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [search, query]);
  const load = useCallback(async () => {
    const seq = ++sequence.current;
    setLoading(true);
    setError('');
    try {
      const r = await api.get('/customers/directory', {
        params: { ...Object.fromEntries(new URLSearchParams(query)), scope: filters.scope || (role === 1 ? 'all' : role === 2 ? 'team' : filters.requirement ? 'authorized' : 'mine') },
      });
      if (seq === sequence.current) setData(r.data.data);
    } catch (e) {
      if (seq === sequence.current)
        setError(e.response?.data?.message || 'Customer directory could not load.');
    } finally {
      if (seq === sequence.current) setLoading(false);
    }
  }, [query, role]);
  useEffect(() => {
    setSelected([]);
    load();
    return () => {
      sequence.current++;
    };
  }, [load]);
  const select = (key, label, options) => (
    <TextField
      select
      fullWidth
      size="small"
      label={label}
      value={filters[key] || ''}
      slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
      onChange={(e) => setFilter(key, e.target.value)}
    >
      {options.map(([value, text]) => (
        <MenuItem key={value} value={value}>
          {text}
        </MenuItem>
      ))}
    </TextField>
  );
  const sort = (key) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      next.set('sort', key);
      next.set(
        'direction',
        old.get('sort') === key && old.get('direction') === 'desc' ? 'asc' : 'desc'
      );
      next.delete('page');
      return next;
    });
  const active = Object.entries(filters).filter(
    ([k, v]) => v && !['page', 'sort', 'direction', 'scope', 'requirement'].includes(k)
  );
  const changed = () => {
    setAction(null);
    load();
  };
  const exportRows = async () => {
    setBusy(true);
    try {
      const r = selected.length
        ? await api.post(
            '/customers/directory/bulk',
            { ids: selected, action: 'export' },
            { responseType: 'blob' }
          )
        : await api.get('/customers/directory', {
            params: { ...filters, scope: filters.scope || (role === 1 ? 'all' : role === 2 ? 'team' : filters.requirement ? 'authorized' : 'mine'), export: 'csv' },
            responseType: 'blob',
          });
      download(r.data);
    } catch {
      toast.error('Export failed. Please retry.');
    } finally {
      setBusy(false);
    }
  };
  const bulk = async (actionName) => {
    setBusy(true);
    try {
      const r = await api.post('/customers/directory/bulk', {
        ids: selected,
        action: actionName,
        owner_id: bulkOwner,
      });
      if (actionName === 'reminder') setReminders(r.data.data);
      else {
        toast.success('Collection owners updated');
        load();
      }
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not complete the action.');
    } finally {
      setBusy(false);
    }
  };
  const card = (key, title, count, amount, colour, Icon) => (
    <Paper
      component="button"
      type="button"
      onClick={() => setFilter('balance', filters.balance === key ? '' : key)}
      aria-pressed={filters.balance === key}
      variant="outlined"
      sx={{
        p: 2,
        textAlign: 'left',
        cursor: 'pointer',
        color: 'inherit',
        bgcolor: filters.balance === key ? '#f1f5f9' : '#fff',
        borderRadius: 2.5,
        boxShadow: 'none',
        borderColor: filters.balance === key ? colour : '#e2e8f0',
        minWidth: 0,
        '&:hover': { borderColor: colour },
        '&:focus-visible': { outline: `3px solid ${colour}` },
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography color="text.secondary" fontWeight={600}>
          {title}
        </Typography>
        <Icon sx={{ color: colour }} />
      </Stack>
      <Typography variant="h4" fontWeight={800} sx={{ mt: .5, color: colour, fontSize: 25 }}>
        {loading ? '—' : currency(amount || 0)}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        {count || 0} customers · Click to filter
      </Typography>
    </Paper>
  );
  return (
    <CustomerWorkspace>
      <Box sx={{ pb: 4,
        '& .MuiButton-outlined.MuiButton-colorPrimary': { color: '#475569', borderColor: '#CBD5E1', bgcolor: '#fff', '&:hover': { bgcolor: '#F8FAFC', borderColor: '#94A3B8' } },
        '& .MuiButton-text.MuiButton-colorPrimary': { color: '#475569', '&:hover': { bgcolor: '#F1F5F9' } },
        '& .MuiButton-root': { boxShadow: 'none', fontWeight: 600, borderRadius: '8px', minHeight: 34 },
        '& .MuiButton-text:not(.Mui-disabled)': { border: '1px solid #CBD5E1', bgcolor: '#fff', px: 1.5, '&:hover': { bgcolor: '#F8FAFC', borderColor: '#94A3B8' } },
      }}>
        <Box data-testid="customer-directory-header" sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(220px,1fr) auto' }, alignItems: 'center', gap: { xs: 1.5, md: 2 }, mb: 2, p: { xs: 2, md: 2 }, bgcolor: '#fff', border: '1px solid #E2E8F0', borderRadius: 3, '& .MuiButton-root': { height: 34, minHeight: 34, alignSelf: 'center', py: .5, px: 1.5, fontSize: '.75rem', whiteSpace: 'nowrap' } }}>
          <Box>
            <Typography variant="overline" color="text.secondary" sx={{ fontSize: 10, lineHeight: 1.5, letterSpacing: ".06em" }}>
              CUSTOMERS & COLLECTIONS
            </Typography>
            <Typography variant="h4" component="h1" fontWeight={800} sx={{ fontSize: { xs: 22, md: 24 }, lineHeight: 1.3, mt: .5 }}>
              {filters.requirement ? `${filters.requirement} Customers` : filters.scope === "mine" ? "My Customers" : role === 2 ? "Team Customers" : role === 1 ? "All Customers" : "My Customers"}
            </Typography>
            <Typography color="text.secondary" sx={{ mt: .75, fontSize: 12, maxWidth: 460, lineHeight: 1.6 }}>
              Manage customer records, collect pending payments and follow up on refunds.
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ justifyContent: { xs: 'flex-start', md: 'flex-end' }, alignSelf: 'center', width: 'auto', flexWrap: 'wrap' }}>
            <Button variant="outlined" startIcon={<Refresh />} disabled={loading} onClick={load}>
              Refresh
            </Button>
            {[1, 2].includes(role) && (
              <Button variant="outlined" onClick={() => setRecycle(true)}>
                Recycle bin
              </Button>
            )}
            {canEdit && (
              <>
                <Button
                  variant="outlined"
                  startIcon={<UploadFileOutlined />}
                  onClick={() => setImporting(true)}
                >
                  Bulk upload
                </Button>
                <Button
                  variant="contained"
                  startIcon={<PersonAddOutlined />}
                  onClick={() => setAdd(true)}
                >
                  Add customer
                </Button>
              </>
            )}
          </Stack>
        </Box>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))', lg: 'repeat(3,minmax(0,1fr))' },
            gap: 1.5,
            mb: 2,
          }}
        >
          {[
            ['Total customers', 'customers', '#1D4ED8', PeopleAltOutlined, ''],
            ['Residential', 'residential_customers', '#0369A1', HomeOutlined, 'Residential'],
            ['Commercial', 'commercial_customers', '#0F766E', StorefrontOutlined, 'Commercial'],
            ['Industrial', 'industrial_customers', '#6D28D9', FactoryOutlined, 'Industrial'],
          ].map(([title, key, color, Icon, type]) => <Paper key={key} component="button" type="button" variant="outlined" onClick={() => setFilter('requirement', type)} sx={{ p: 2, textAlign: 'left', cursor: 'pointer', borderRadius: 2.5, borderColor: '#E2E8F0', bgcolor: '#fff', color: '#334155', boxShadow: 'none', '&:hover': { borderColor: color }, '&:focus-visible': { outline: `2px solid ${color}`, outlineOffset: 2 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}><Typography fontSize={12} fontWeight={700}>{title}</Typography><Box sx={{ display: 'grid', placeItems: 'center', p: .75, borderRadius: 2, bgcolor: '#F8FAFC', color }}><Icon sx={{ fontSize: 20 }} /></Box></Box>
            <Typography sx={{ fontSize: 25, fontWeight: 800, color, mt: .5 }}>{data.cards[key] || 0}</Typography>
            <Typography fontSize={11} color="text.secondary">{type ? 'Customers in this category' : 'Customers in your current view'}</Typography>
          </Paper>)}
          {card(
            'outstanding',
            'Outstanding to receive',
            data.cards.outstanding_customers,
            data.cards.outstanding,
            '#0369A1',
            AccountBalanceWalletOutlined
          )}
          {card(
            'refund',
            'Refund due · payable to customers',
            data.cards.refund_customers,
            data.cards.refund_due,
            '#7C3AED',
            KeyboardReturnOutlined
          )}
        </Box>
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3, mb: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: filtersOpen ? 2.5 : 0 }} alignItems="center">
            <TextField fullWidth size="small" label="Search customers" placeholder="Name, code, phone, email or city" value={search} onChange={e => setSearch(e.target.value)} sx={{ flex: 1 }} />
            <Button variant="outlined" startIcon={<FilterListOutlined />} aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>Filters</Button>
            <Button variant="outlined" color="inherit" startIcon={<RestartAltOutlined />} onClick={resetFilters}>Reset filters</Button>
          </Stack>
          <Collapse in={filtersOpen}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'repeat(2,minmax(0,1fr))',
                lg: 'repeat(4,minmax(0,1fr))',
              },
              gap: 2,
            }}
          >
            {['created_from', 'created_to'].map(key => <TextField key={key} fullWidth size="small" type="date" label={key === 'created_from' ? 'Created from' : 'Created until'} value={filters[key] || ''} onChange={e => setFilter(key, e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />)}
            {select('customer_status', 'Customer status', [['', 'All statuses'], ['Active', 'Active'], ['Inactive', 'Inactive']])}
            {select('requirement', 'Customer type', [
              ['', 'All types'],
              ...['Residential', 'Commercial', 'Industrial'].map((v) => [v, v]),
            ])}
            {select('balance', 'Balance type', balances)}
            {select('due', 'Payment due', dueOptions)}
            {select('age', 'Overdue age', [
              ['', 'Any overdue age'],
              ...['1-15', '16-30', '31-60', '60+'].map((v) => [v, `${v} days`]),
            ])}
            {select('followup', 'Follow-up status', [
              ['', 'Any follow-up status'],
              ...['Not contacted', 'Contacted', 'Promised to pay', 'Promise broken'].map((v) => [
                v,
                v,
              ]),
            ])}
            {select('loan', 'Loan status', [
              ['', 'Any loan status'],
              ['awaited', 'Loan awaiting disbursement'],
              ['disbursed', 'Loan disbursed'],
              ['none', 'No loan'],
            ])}
            {select('owner', 'Collection owner', [
              ['', 'Any owner'],
              ...data.options.owners.map((o) => [String(o.id), o.full_name]),
            ])}
            {select('stage', 'Project stage', [
              ['', 'Any stage'],
              ...data.options.stages.map((s) => [s, s]),
            ])}
            {select('source', 'Lead source', [
              ['', 'All sources'],
              ...data.options.sources.map((s) => [s, s]),
            ])}
            {['min', 'max'].map((k) => (
              <TextField
                fullWidth
                key={k}
                size="small"
                label={`${k === 'min' ? 'Minimum' : 'Maximum'} balance (₹)`}
                value={filters[k] || ''}
                onChange={(e) => {
                  if (/^\d*(\.\d{0,2})?$/.test(e.target.value)) setFilter(k, e.target.value);
                }}
                slotProps={{ htmlInput: { inputMode: 'decimal' } }}
              />
            ))}
            {filters.due === 'custom' &&
              ['from', 'to'].map((k) => (
                <TextField
                  fullWidth
                  key={k}
                  size="small"
                  label={k === 'from' ? 'Due from' : 'Due until'}
                  type="date"
                  value={filters[k] || ''}
                  onChange={(e) => setFilter(k, e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              ))}
          </Box>
          <Stack direction="row" justifyContent="flex-end" sx={{ mt: 2 }}><Button variant="contained" size="small" onClick={() => setFiltersOpen(false)}>Apply filters</Button></Stack>
          </Collapse>
          <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
            {active.map(([key, value]) => (
              <Chip
                key={key}
                label={
                  key === 'owner'
                    ? `Owner: ${data.options.owners.find((o) => String(o.id) === value)?.full_name || value}`
                    : labelFor(key, value)
                }
                onDelete={() => setFilter(key, '')}
              />
            ))}
            {active.length > 0 && (
              <Button
                size="small"
                onClick={() => {
                  resetFilters();
                }}
              >
                Clear all
              </Button>
            )}
            <Button
              size="small"
              startIcon={<ContentCopyOutlined />}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(window.location.href);
                  toast.success('Filtered view link copied');
                } catch {
                  toast.error('Could not copy link');
                }
              }}
            >
              Share view
            </Button>
            {canRecord && (
              <Button size="small" onClick={() => setAction({ type: 'settings' })}>
                Refund alert: {data.refund_alert_days || 7} days
              </Button>
            )}
          </Stack>
        </Paper>
        <Paper variant="outlined" sx={{ p: 1.5, mb: 2, borderRadius: 2.5, borderColor: '#E2E8F0', boxShadow: 'none' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            <Typography role="status" fontSize={13} fontWeight={700}>{loading ? 'Loading customers...' : `${data.totals.customers || 0} customers found`}</Typography>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <Button size="small" variant="outlined" color="success" startIcon={<DownloadOutlined />} disabled={busy || loading} onClick={exportRows} sx={{ bgcolor: '#F0FDF4', border: '1px solid #86EFAC' }}>{selected.length ? `Export ${selected.length} selected` : 'Export filtered CSV'}</Button>
        <Stack direction="row" spacing={1} sx={{ gap: .75 }}>
          <Button
            variant="outlined" color="inherit"
            sx={{ '&&': { bgcolor: view === 'table' ? '#E8EEF5' : '#fff', color: '#334155', borderColor: '#CBD5E1' } }}
            onClick={() => setView('table')}
          >
            Table view
          </Button>
          <Button
            variant="outlined" color="inherit"
            sx={{ '&&': { bgcolor: view === 'cards' ? '#E8EEF5' : '#fff', color: '#334155', borderColor: '#CBD5E1' } }}
            onClick={() => setView('cards')}
          >
            Card view
          </Button>
        </Stack>
            </Box>
          </Box>
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ pt: 1.25, mt: 1.25, borderTop: '1px solid #E9EDF5' }}>
          <Checkbox slotProps={{ input: { 'aria-label': 'Select customer page' } }} checked={data.rows.length > 0 && data.rows.every(c => selected.includes(c.id))} indeterminate={data.rows.some(c => selected.includes(c.id)) && !data.rows.every(c => selected.includes(c.id))} onChange={e => setSelected(old => e.target.checked ? [...new Set([...old,...data.rows.map(c => c.id)])] : old.filter(id => !data.rows.some(c => c.id === id)))} />
          <Typography variant="body2">Select page ({data.rows.length})</Typography>
          <Typography variant="body2" color="text.secondary">{selected.length} selected</Typography>
        </Stack>
        </Paper>
        {selected.length > 0 && (
          <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2 }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography fontWeight={700}>{selected.length} selected</Typography>
              <Button disabled={busy} onClick={() => bulk('reminder')}>
                Prepare WhatsApp reminders
              </Button>
              {role !== 3 && (
                <>
                  <TextField
                    size="small"
                    select
                    label="Assign owner"
                    value={bulkOwner}
                    onChange={(e) => setBulkOwner(e.target.value)}
                    sx={{ minWidth: 180 }}
                  >
                    {data.options.owners.map((o) => (
                      <MenuItem key={o.id} value={o.id}>
                        {o.full_name}
                      </MenuItem>
                    ))}
                  </TextField>
                  <Button disabled={busy || !bulkOwner} onClick={() => bulk('assign')}>
                    Assign
                  </Button>
                </>
              )}
              {canConvert && <Button variant="outlined" disabled={selected.length > 100} onClick={() => setConversion({ ids: [...selected] })}>Convert to projects</Button>}
              <Button onClick={() => setSelected([])}>Clear selection</Button>
            </Stack>
          </Paper>
        )}
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} action={<Button onClick={load}>Retry</Button>}>
            {error}
          </Alert>
        )}

        {view === 'cards' && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0,1fr)',
              gap: 2,
            }}
          >
            {data.rows.map((c) => (
              <Paper key={c.id} variant="outlined" sx={{ p: { xs: 2, md: 2.5 }, borderRadius: 2.5, borderColor: '#94A3B8', boxShadow: 'none' }}>
                <Stack direction={{ xs: 'column', lg: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', lg: 'center' }} spacing={1.5}>
                  <Stack direction="row" alignItems="center" sx={{ flexWrap: 'wrap', gap: 1, minWidth: 0 }}>
                    <Checkbox checked={selected.includes(c.id)} slotProps={{ input: { 'aria-label': `Select ${c.customer_name}` } }} onChange={e => setSelected(old => e.target.checked ? [...new Set([...old,c.id])] : old.filter(id => id !== c.id))} />
                    <Avatar sx={{ bgcolor: '#EFF6FF', color: '#2563EB', width: 40, height: 40 }}>{c.customer_name?.charAt(0)}</Avatar>
                    <Button color="inherit" sx={{ '&&': { border: 0, bgcolor: 'transparent', px: 0, '&:hover': { border: 0, bgcolor: 'transparent', textDecoration: 'underline' } }, p: 0, fontSize: '1.05rem', fontWeight: 800, color: 'text.primary' }} onClick={() => navigate(`${(workspacePrefix(user) || (role === 3 ? '/sales' : ''))}/customers/${c.id}`)}>{c.customer_name}</Button>
                    <Chip size="small" label={c.customer_code} sx={{ bgcolor: '#EFF6FF', color: '#1D4ED8', borderRadius: 1, fontWeight: 700 }} />
                    <Chip size="small" label={c.solar_requirement} sx={{ bgcolor: '#F1F5F9', color: '#475569', borderRadius: 1 }} />
                    <Chip size="small" label={c.status || 'Active'} sx={{ bgcolor: c.status === 'Inactive' ? '#F1F5F9' : '#ECFDF5', color: c.status === 'Inactive' ? '#64748B' : '#047857', borderRadius: 1, fontWeight: 700 }} />
                  </Stack>
                  <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                    <Button size="small" variant="outlined" color="info" component="a" href={`tel:${c.mobile_number}`} sx={{ '&&': { color: '#0369A1', bgcolor: '#F0F9FF', borderColor: '#BAE6FD' } }} startIcon={<CallOutlined />}>Call</Button>
                    <Button size="small" color="success" sx={{ bgcolor: '#F0FDF4', borderColor: '#BBF7D0' }} variant="outlined" component="a" href={whatsapp(c)} target="_blank" rel="noopener noreferrer" startIcon={<WhatsApp />}>WhatsApp</Button>
                    <Button size="small" variant="outlined" onClick={() => navigate(`${(workspacePrefix(user) || (role === 3 ? '/sales' : ''))}/customers/${c.id}`)} startIcon={<CustomerIcon name="View" />}>View</Button>
                    {canConvert && !Number(c.total_projects) && <Button size="small" variant="outlined" onClick={() => setConversion({ customer: c })}>Convert to project</Button>}
                    <IconButton size="small" aria-label={`Actions for ${c.customer_name}`} aria-haspopup="menu" onClick={e => setCustomerMenu({ anchor: e.currentTarget, customer: c })} sx={{ border: '1px solid #E2E8F0', borderRadius: 1.5 }}><MoreVert fontSize="small" /></IconButton>
                  </Stack>
                </Stack>
                <Stack direction="row" spacing={1} sx={{ mt: 1.5, pb: 2, borderBottom: '1px solid #EDF0F5' }}>
                  <Chip size="small" sx={{ bgcolor: '#F8FAFC', color: '#64748B', borderRadius: 1 }} label={`Created by: ${c.created_by_name || 'Not recorded'}`} />
                  <Chip size="small" sx={{ bgcolor: '#FFFBEB', color: '#92400E', borderRadius: 1 }} label={`Outstanding: ${currency(c.ledger.balance_due)}`} />
                  {c.ledger.refund_due > 0 && <Chip size="small" sx={{ bgcolor: '#F5F3FF', color: '#6D28D9', borderRadius: 1 }} label={`Refund due: ${currency(c.ledger.refund_due)}`} />}
                </Stack>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))', lg: 'repeat(3,minmax(0,1fr))' }, gap: 2, py: 2 }}>
                  {[
                    ['Phone', c.mobile_number], ['Email', c.email], ['Location', [c.city,c.state].filter(Boolean).join(', ')],
                    ['Assigned to', c.assigned_to_name || 'Unassigned'], ['Source', c.effective_lead_source], ['Collection owner', c.collection_owner_name],
                    ['Contract total', currency(c.ledger.contract_total)], ['Received', currency(c.ledger.total_received)], ['Next due', c.ledger.next_due_date || 'Not scheduled'],
                    ['Created date', c.created_at ? new Date(c.created_at).toLocaleDateString('en-IN') : null], ['Updated date', c.updated_at ? new Date(c.updated_at).toLocaleDateString('en-IN') : null], ['Lead ID', c.lead_code],
                    ['Alternate phone', c.alternate_number], ['Address', c.address], ['Pincode', c.pincode],
                    ['Promised date', c.promised_date], ['Last follow-up', c.last_followup_at ? new Date(c.last_followup_at).toLocaleString('en-IN') : null], ['Days overdue', c.ledger.days_overdue || '0'],
                    ['Loan sanctioned', currency(c.ledger.loan_sanctioned || 0)], ['Loan disbursed', currency(c.ledger.loan_disbursed || 0)], ['Refund due', currency(c.ledger.refund_due)],
                    ['Projects', `${c.total_projects || 0} projects / ${c.total_system_kw || c.plant_size_kw || 0} kW`], ['Follow-up status', c.followup_status], ['Project stage', c.project_stages?.join(', ')],
                  ].map(([label,value]) => <Box key={label} sx={{ display: 'flex', alignItems: 'baseline', gap: .75, minWidth: 0 }}><Box sx={{ color: /Phone|phone/.test(label) ? '#0F766E' : /date|follow-up|due/.test(label) ? '#64748B' : /Email|Loan|Received/.test(label) ? '#6366F1' : '#64748B', display: 'flex', alignSelf: 'center', flexShrink: 0 }}><CustomerIcon name={label} size={17} /></Box><Typography variant="body2" sx={{ minWidth: 0, color: '#475569', overflowWrap: 'anywhere', fontSize: 12 }}><Box component="span" fontWeight={800} color="#334155">{label}: </Box>{value || 'Not recorded'}</Typography></Box>)}
                </Box>
                {c.last_note && <Typography variant="body2" sx={{ pb: 2, whiteSpace: 'pre-wrap' }}><CustomerIcon name="Latest follow-up note" /> <strong>Latest follow-up note: </strong>{c.last_note}</Typography>}
                {c.notes && <Typography variant="body2" sx={{ pb: 2, whiteSpace: 'pre-wrap' }}><CustomerIcon name="Notes" /> <strong>Notes: </strong>{c.notes}</Typography>}
                <Stack direction="row" spacing={1} sx={{ pt: 1.5, borderTop: '1px solid #EDF0F5' }}>
                  <Button startIcon={<CustomerIcon name="Breakdown" />} size="small" variant="outlined" color="info" sx={{ '&&': { color: '#1D4ED8', borderColor: '#BFDBFE', bgcolor: '#EFF6FF' } }} onClick={() => setDrawer(c)}>Breakdown</Button>
                  <Button startIcon={<CustomerIcon name="Add note" />} size="small" color="secondary" sx={{ '&&': { color: '#6D28D9' } }} onClick={() => setAction({ type: 'note', customer: c })}>Add note</Button>
                  <Button startIcon={<CustomerIcon name="Promise date" />} size="small" color="info" sx={{ '&&': { color: '#0369A1' } }} onClick={() => setAction({ type: 'promise', customer: c })}>Promise date</Button>
                  <Button startIcon={<CustomerIcon name="Done" />} size="small" color="success" onClick={() => setAction({ type: 'done', customer: c })}>Done</Button>
                  {canRecord && <Button startIcon={<CustomerIcon name="Record payment / refund" />} size="small" color="success" onClick={() => setDrawer(c)}>Record payment / refund</Button>}

                </Stack>
              </Paper>
            ))}
          </Box>
        )}
        <Menu anchorEl={customerMenu?.anchor || null} open={Boolean(customerMenu)} onClose={() => setCustomerMenu(null)}>
          {[
            ...(canConvert ? [['Convert to project', c => setConversion({ customer: c })]] : []),
            ['View customer', c => navigate(`${(workspacePrefix(user) || (role === 3 ? '/sales' : ''))}/customers/${c.id}`)],
            ['Breakdown / history', c => setDrawer(c)],
            ['Add note', c => setAction({ type: 'note', customer: c })],
            ['Promise date', c => setAction({ type: 'promise', customer: c })],
            ['Done', c => setAction({ type: 'done', customer: c })],
            ...(canRecord ? [['Record payment / refund', c => setDrawer(c)]] : []),
            ...([1,2].includes(role) ? [['Delete customer', c => setDeleteCustomer(c)]] : []),
          ].map(([label, run]) => <MenuItem key={label} onClick={() => { const c = customerMenu.customer; setCustomerMenu(null); run(c); }} sx={{ color: label === 'Delete customer' ? 'error.main' : 'inherit' }}><Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><CustomerIcon name={label} />{label}</Box></MenuItem>)}
        </Menu>
        <Paper
          variant="outlined"
          sx={{ borderRadius: 3, overflow: 'hidden', display: view === 'table' ? 'block' : 'none' }}
        >
          <TableContainer>
            <Table
              sx={{
                minWidth: 1500,
                '& th:first-of-type, & td:first-of-type': {
                  position: 'sticky',
                  left: 0,
                  bgcolor: 'background.paper',
                  zIndex: 2,
                },
                '& th:nth-of-type(2), & td:nth-of-type(2)': {
                  position: 'sticky',
                  left: 48,
                  bgcolor: 'background.paper',
                  zIndex: 2,
                  boxShadow: '2px 0 3px #e2e8f0',
                },
                '& th:nth-of-type(-n+2)': { bgcolor: '#0f172a' },
              }}
              aria-label="Customer collections"
            >
              <TableHead sx={{ bgcolor: '#f8fafc' }}>
                <TableRow>
                  <TableCell padding="checkbox">
                    <Checkbox
                      inputProps={{ 'aria-label': 'Select current page' }}
                      checked={
                        data.rows.length > 0 && data.rows.every((r) => selected.includes(r.id))
                      }
                      indeterminate={
                        data.rows.some((r) => selected.includes(r.id)) &&
                        !data.rows.every((r) => selected.includes(r.id))
                      }
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...new Set([...selected, ...data.rows.map((r) => r.id)])]
                            : selected.filter((id) => !data.rows.some((r) => r.id === id))
                        )
                      }
                    />
                  </TableCell>
                  {[
                    ['name', 'Customer'],
                    ['outstanding', 'Outstanding to receive'],
                    ['refund', 'Refund due'],
                    ['due', 'Next due date'],
                    ['overdue', 'Days overdue'],
                    ['followup', 'Last follow-up'],
                    ['promised', 'Promised date'],
                  ].map(([key, label]) => (
                    <TableCell key={key}>
                      <TableSortLabel
                        active={filters.sort === key}
                        direction={filters.direction === 'asc' ? 'asc' : 'desc'}
                        onClick={() => sort(key)}
                      >
                        {label}
                      </TableSortLabel>
                    </TableCell>
                  ))}
                  <TableCell>Owner / status</TableCell>
                  <TableCell>Follow-up actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={10} align="center">
                      <CircularProgress size={24} sx={{ my: 4 }} />
                    </TableCell>
                  </TableRow>
                ) : data.rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} align="center" sx={{ py: 6 }}>
                      No customers match these filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  data.rows.map((c) => (
                    <TableRow hover key={c.id} sx={{ '& td': { verticalAlign: 'top', py: 2 } }}>
                      <TableCell padding="checkbox">
                        <Checkbox
                          checked={selected.includes(c.id)}
                          slotProps={{ input: { 'aria-label': `Select ${c.customer_name}` } }}
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, c.id]
                                : selected.filter((id) => id !== c.id)
                            )
                          }
                        />
                      </TableCell>
                      <TableCell sx={{ minWidth: 210 }}>
                        <Button
                          sx={{
                            p: 0,
                            textAlign: 'left',
                            justifyContent: 'flex-start',
                            fontWeight: 700,
                          }}
                          onClick={() => navigate(`${(workspacePrefix(user) || (Number(user?.role_id) === 3 ? '/sales' : ''))}/customers/${c.id}`)}
                        >
                          {c.customer_name}
                        </Button>
                        <Typography variant="caption" display="block" color="text.secondary">
                          {c.customer_code}
                        </Typography>
                        <Typography variant="body2">{c.mobile_number}</Typography>
                        <Chip
                          size="small"
                          label={c.solar_requirement || 'Residential'}
                          sx={{ mt: 1 }}
                        />
                      </TableCell>
                      <TableCell>
                        <Button
                          onClick={() => setDrawer(c)}
                          sx={{
                            p: 0,
                            color: c.ledger.days_overdue ? 'error.main' : '#b45309',
                            fontWeight: 700,
                          }}
                        >
                          {c.ledger.has_financial_record
                            ? c.ledger.balance_due
                              ? currency(c.ledger.balance_due)
                              : '—'
                            : 'No invoice'}
                        </Button>
                        {!c.ledger.invoice_count && c.ledger.has_financial_record && (
                          <Typography variant="caption" display="block">
                            Opening record · No tax invoice
                          </Typography>
                        )}
                        {c.ledger.loan_awaited > 0 && (
                          <Typography variant="caption" display="block" color="info.main">
                            Loan awaited {currency(c.ledger.loan_awaited)}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Button
                          onClick={() => setDrawer(c)}
                          sx={{ p: 0, color: '#7e22ce', fontWeight: 700 }}
                        >
                          {c.ledger.has_financial_record
                            ? c.ledger.refund_due
                              ? currency(c.ledger.refund_due)
                              : '—'
                            : 'No invoice'}
                        </Button>
                      </TableCell>
                      <TableCell>
                        {c.ledger.next_due_date || (c.ledger.balance_due ? 'No due date set' : '—')}
                        {c.ledger.no_due_date && c.ledger.next_due_date && (
                          <Typography variant="caption" display="block">
                            Some amounts have no due date
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell
                        sx={{
                          color: c.ledger.days_overdue ? 'error.main' : 'inherit',
                          fontWeight: 600,
                        }}
                      >
                        {c.ledger.days_overdue || '—'}
                      </TableCell>
                      <TableCell sx={{ minWidth: 190, maxWidth: 250 }}>
                        <Typography variant="body2">
                          {c.last_followup_at
                            ? new Date(c.last_followup_at).toLocaleDateString('en-IN')
                            : '—'}
                        </Typography>
                        <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>
                          {c.last_note}
                        </Typography>
                      </TableCell>
                      <TableCell>{c.promised_date || '—'}</TableCell>
                      <TableCell>
                        <Typography variant="body2">{c.collection_owner_name}</Typography>
                        <Chip
                          size="small"
                          sx={{ mt: 1 }}
                          color={c.followup_status === 'Promise broken' ? 'error' : 'default'}
                          label={c.followup_status}
                        />
                      </TableCell>
                      <TableCell sx={{ minWidth: 235 }}>
                        <Stack direction="row" spacing={0.5}>
                          <IconButton
                            component="a"
                            href={`tel:${c.mobile_number}`}
                            aria-label={`Call ${c.customer_name}`}
                          >
                            <CallOutlined fontSize="small" />
                          </IconButton>
                          <IconButton
                            component="a"
                            href={whatsapp(c)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`WhatsApp ${c.customer_name}`}
                            sx={{ color: '#15803d' }}
                          >
                            <WhatsApp fontSize="small" />
                          </IconButton>
                          <Button size="small" onClick={() => setDrawer(c)}>
                            Breakdown
                          </Button>
                        </Stack>
                        <Stack direction="row" spacing={0.5}>
                          <Button
                            size="small"
                            onClick={() => setAction({ type: 'note', customer: c })}
                          >
                            Add note
                          </Button>
                          <Button
                            size="small"
                            onClick={() => setAction({ type: 'promise', customer: c })}
                          >
                            Promise date
                          </Button>
                          <Button
                            size="small"
                            onClick={() => setAction({ type: 'done', customer: c })}
                          >
                            Done
                          </Button>
                        </Stack>
                        {canConvert && !Number(c.total_projects) && <Button size="small" variant="outlined" onClick={() => setConversion({ customer: c })}>Convert to project</Button>}
                        {[1, 2].includes(role) && <Button size="small" variant="outlined" color="error" startIcon={<DeleteOutlineIcon />} aria-label={`Delete ${c.customer_name}`} onClick={() => setDeleteCustomer(c)}>Delete</Button>}
                        {canRecord && (c.ledger.balance_due > 0 || c.ledger.refund_due > 0) && (
                          <Button size="small" variant="outlined" onClick={() => setDrawer(c)}>
                            Record payment / refund
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary">
            20 customers per page · Subsidy excluded from collections
          </Typography>
          <Pagination
            count={data.pages || 1}
            page={Math.min(Number(filters.page) || 1, data.pages || 1)}
            onChange={(_, p) =>
              setParams((old) => {
                const n = new URLSearchParams(old);
                n.set('page', p);
                return n;
              })
            }
          />
        </Stack>
        {conversion && <CreateProjectFromCustomerModal open customer={conversion.customer} bulkIds={conversion.ids || []} onClose={() => setConversion(null)} onSuccess={converted} />}
        {add && <AddCustomerModal open onClose={() => setAdd(false)} onCustomerCreated={load} />}
        {importing && (
          <ImportCustomersDialog
            open
            onClose={() => setImporting(false)}
            onImported={load}
            manager={role === 2}
          />
        )}
        {recycle && <CustomerRecycleDialog onClose={() => setRecycle(false)} onRestored={load} />}
        {deleteCustomer && <CustomerDeleteDialog customer={deleteCustomer} onClose={() => setDeleteCustomer(null)} onDeleted={() => { setSelected(current => current.filter(id => id !== deleteCustomer.id)); setDeleteCustomer(null); toast.success('Customer moved to recycle bin.'); load(); }} />}
        {drawer && (
          <CustomerCollectionsDrawer
            customer={drawer}
            today={data.today}
            canRecord={canRecord}
            canPlan={canEdit}
            onClose={() => setDrawer(null)}
            onChanged={load}
          />
        )}
        {action && (
          <CollectionActionDialog
            key={`${action.type}-${action.customer?.id || ''}`}
            action={action.type}
            customer={action.customer}
            owners={data.options.owners}
            today={data.today}
            onClose={() => setAction(null)}
            onSaved={changed}
          />
        )}
        {reminders && (
          <Dialog open fullWidth maxWidth="sm" onClose={() => setReminders(null)}>
            <DialogTitle>WhatsApp reminders</DialogTitle>
            <DialogContent>
              <Alert severity="info" sx={{ mb: 2 }}>
                Review and send each prefilled message in WhatsApp. Messages are not sent
                automatically.
              </Alert>
              <Stack spacing={1}>
                {reminders.map((r) => (
                  <Button
                    key={r.id}
                    component="a"
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="outlined"
                  >
                    Open reminder · {r.customer_name}
                  </Button>
                ))}
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setReminders(null)}>Close</Button>
            </DialogActions>
          </Dialog>
        )}
      </Box>
    </CustomerWorkspace>
  );
}
