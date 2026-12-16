import { useEffect, useState, useRef } from 'react';
import { Autocomplete, TextField, Button, Alert, Stack } from '@mui/material';
import api from '../../../api/axios';
export default function StockCustomerSelect({
  value,
  onChange,
  sx
}) {
  const sequence = useRef(0);
  const [search, setSearch] = useState(''),
    [rows, setRows] = useState([]),
    [more, setMore] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const load = async (offset = 0) => {
    const request = ++sequence.current;
    setBusy(true);
    try {
      const {
        data
      } = await api.get('/stock/customers', {
        params: {
          search,
          offset
        }
      });
      if (request !== sequence.current) return;
      setRows(old => offset ? [...old, ...data.data.rows] : data.data.rows);
      setMore(data.data.has_more);
      setError('');
    } catch {
      if (request !== sequence.current) return;
      setError('Customers could not load. Retry your search.');
    } finally {
      if (request === sequence.current) setBusy(false);
    }
  };
  useEffect(() => {
    const t = setTimeout(() => load(), 250);
    return () => {
      clearTimeout(t);
      sequence.current++;
    };
  }, [search]);
  return <Stack sx={{gap:1, minWidth:0}}><Autocomplete fullWidth freeSolo={false} noOptionsText={error ? 'Search unavailable' : 'No customers found'} value={value || null} options={rows} loading={busy} filterOptions={x => x} isOptionEqualToValue={(a, b) => Number(a.id) === Number(b.id)} renderOption={(props, option) => { const {key, ...rest} = props; return <li key={key} {...rest} style={{...rest.style, overflowWrap:'anywhere', whiteSpace:'normal'}}>{`${option.customer_name} - ${option.mobile_number || ''}${option.city ? ` (${option.city})` : ''}`}</li>; }} getOptionLabel={o => `${o.customer_name} - ${o.mobile_number || ''}${o.city ? ` (${o.city})` : ''}`} onInputChange={(_, text, reason) => {
      if (reason === 'input' || reason === 'clear') setSearch(text);
    }} onChange={(_, v) => onChange(v)} renderInput={params => <TextField {...params} size="small" label="Customer / Site Name" placeholder="Search name or phone" sx={sx} />} />{more && <Button variant="outlined" size="small" disabled={busy} onClick={() => load(rows.length)}>Load more customers</Button>}{error && <Alert severity="error">{error}</Alert>}</Stack>;
}
