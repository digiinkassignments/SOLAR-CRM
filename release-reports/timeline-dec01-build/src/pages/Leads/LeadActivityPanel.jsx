import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import HistoryIcon from '@mui/icons-material/History';
import api from '../../api/axios';
import RelatedActivityRecord from './RelatedActivityRecord';
import ActivityEventDetails from './ActivityEventDetails';
import { leadDate } from './LeadSummaryViews';
const filters = [['all','All'],['calls','Calls'],['survey','Survey'],['status','Status'],['quotation','Quotation'],['notes','Notes']];
export default function LeadActivityPanel({ leadId, userId }) {
  const [filter, setFilter] = useState('all');
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [mode, setMode] = useState('Note');
  const [internal, setInternal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editedText, setEditedText] = useState('');
  const sequence = useRef(0);
  const load = useCallback(async (nextPage = 1) => {
    const request = ++sequence.current;
    setLoading(true); setError('');
    try {
      const response = await api.get(`/leads/${leadId}/logs`, { params: { filter, page: nextPage, limit: 20 } });
      if (request !== sequence.current) return;
      const result = response.data.data;
      setItems(previous => nextPage === 1 ? result.data : [...new Map([...previous, ...result.data].map(entry => [entry.id, entry])).values()]);
      setTotal(result.total); setPage(nextPage);
    } catch (error) { if (request === sequence.current) setError(error.response?.data?.message || 'Could not load lead activity.'); }
    finally { if (request === sequence.current) setLoading(false); }
  }, [leadId, filter]);
  useEffect(() => { setItems([]); setEditing(null); load(); return () => { sequence.current++; }; }, [load]);
  async function saveNote() {
    setSaving(true); setError('');
    try {
      await api.post(`/leads/${leadId}/followups`, { note: note.trim(), followup_type: mode, visibility: internal ? 'internal' : 'all' });
      setNote(''); await load();
    } catch (error) { setError(error.response?.data?.message || 'Could not save remark.'); }
    finally { setSaving(false); }
  }
  async function saveEdit(entry) {
    setSaving(true); setError('');
    try { await api.patch(`/leads/${leadId}/logs/${entry.id}`, { text: editedText }); setEditing(null); await load(); }
    catch (error) { setError(error.response?.data?.message || 'Could not edit this remark.'); }
    finally { setSaving(false); }
  }
  return <Stack spacing={2}>
    <Stack direction="row" justifyContent="space-between" alignItems="center"><Typography variant="h6"><HistoryIcon sx={{ verticalAlign: 'middle', mr: 1 }} />Lead Activity</Typography><Button disabled={loading} onClick={() => load()}>Refresh</Button></Stack>
    <Typography variant="body2" color="text.secondary">The same lead history shown in Lead Management. Newest first - Asia/Kolkata (IST).</Typography>
    <TextField label="Add remark or discussion" multiline minRows={3} value={note} onChange={event => setNote(event.target.value)} inputProps={{ maxLength: 2000 }} />
    <Stack direction="row" gap={1} useFlexGap flexWrap="wrap" alignItems="center">
      <TextField select size="small" label="Mode" value={mode} onChange={event => setMode(event.target.value)} sx={{ minWidth: 150 }}>{['Note','Phone Call','WhatsApp','Meeting'].map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>
      <FormControlLabel control={<Checkbox checked={internal} onChange={event => setInternal(event.target.checked)} />} label="Internal only" />
      <Button variant="contained" disabled={saving || !note.trim()} onClick={saveNote}>Add note</Button>
    </Stack>
    {error && <Alert severity="error">{error}</Alert>}
    <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>{filters.map(([value,label]) => <Button key={value} variant={filter === value ? 'contained' : 'outlined'} onClick={() => setFilter(value)}>{label}</Button>)}</Stack>
    <Typography variant="caption">{total} updates</Typography>
    {items.map(entry => <Paper key={entry.id} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
      <Stack direction="row" gap={1} useFlexGap flexWrap="wrap" alignItems="center"><Chip size="small" label={entry.event_type} /><Typography fontWeight={700} variant="body2">{entry.actor_name}</Typography><Typography variant="caption" color="text.secondary">{leadDate(entry.created_at)}</Typography>{entry.visibility === 'internal' && <Chip size="small" label="Internal" />}</Stack>
      <Typography sx={{ mt: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{entry.text}</Typography>
      <ActivityEventDetails entry={entry} /><RelatedActivityRecord leadId={leadId} entry={entry} />
      {Number(entry.actor_id) === Number(userId) && new Date(entry.editable_until).getTime() > Date.now() && (editing === entry.id ? <Box sx={{ mt: 1 }}><TextField fullWidth multiline label="Edit remark" value={editedText} onChange={event => setEditedText(event.target.value)} inputProps={{ maxLength: 2000 }} /><Button disabled={saving || !editedText.trim()} onClick={() => saveEdit(entry)}>Save edit</Button><Button onClick={() => setEditing(null)}>Cancel</Button></Box> : <Button size="small" onClick={() => { setEditing(entry.id); setEditedText(entry.text); }}>Edit remark</Button>)}
    </Paper>)}
    {loading && <Typography>Loading activity...</Typography>}
    {!loading && !items.length && !error && <Typography>No activity recorded.</Typography>}
    {items.length < total && <Button disabled={loading} onClick={() => load(page + 1)}>Load more</Button>}
  </Stack>;
}
