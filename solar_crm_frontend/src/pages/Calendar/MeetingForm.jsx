import React, { useEffect, useState, useRef } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  TextField,
  Button,
  IconButton,
  Typography,
  MenuItem,
  Chip,
  Alert,
  CircularProgress,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import Add from '@mui/icons-material/Add';
import api from '../../api/axios';
import { localInput, toISO } from './calendarTime';
export const eventColors = ['#2563EB', '#7C3AED', '#0891B2', '#059669', '#DB2777', '#C2410C'];
export default function MeetingForm({ initial, onClose, onSaved, employee }) {
  const [data, setData] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [discard, setDiscard] = useState(false),
    [query, setQuery] = useState(''),
    [kind, setKind] = useState('employee'),
    [results, setResults] = useState([]),
    [searching, setSearching] = useState(false);
  const original = useRef('');
  useEffect(() => {
    if (initial) {
      const value = {
        title: initial.title || '',
        start: localInput(initial.start),
        end: localInput(initial.end),
        location: initial.location || '',
        description: initial.description || '',
        color: initial.color || eventColors[0],
        reminder_minutes: initial.id ? initial.reminder_minutes : 15,
        guests: (initial.guests || [])
          .filter((g) => Number(g.user_id) !== Number(initial.organizer_id))
          .map((g) => ({ kind: g.kind, id: g.ref_id, name: g.name, email: g.email })),
      };
      original.current = JSON.stringify(value);
      setData(value);
      setError('');
      setQuery('');
      setDiscard(false);
    }
  }, [initial]);
  const dirty = data && JSON.stringify(data) !== original.current;
  useEffect(() => {
    if (!initial || !dirty) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [initial, dirty]);
  useEffect(() => {
    if (!initial || kind === 'email' || !query.trim()) {
      setResults([]);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      api
        .get('/calendar/guests', { params: { q: query, kind }, signal: controller.signal })
        .then((r) => {
          if (active) setResults(r.data.data);
        })
        .catch((e) => {
          if (active && e.code !== 'ERR_CANCELED') setError('Guest search failed. Please retry.');
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [initial, kind, query]);
  const close = () => {
    if (busy) return;
    if (dirty) setDiscard(true);
    else onClose();
  };
  const change = (key, value) => setData((v) => ({ ...v, [key]: value }));
  const add = (guest) => {
    if (data.guests.length >= 30) {
      setError('Maximum 30 added guests.');
      return;
    }
    if (
      data.guests.some((g) => g.kind === guest.kind && g.id === guest.id && g.email === guest.email)
    ) {
      setQuery('');
      return;
    }
    change('guests', [...data.guests, guest]);
    setQuery('');
    setResults([]);
  };
  const save = async (e) => {
    e.preventDefault();
    if (discard) return;
    setError('');
    if (
      !data.title.trim() ||
      !data.start ||
      !data.end ||
      Date.parse(data.end + '+05:30') <= Date.parse(data.start + '+05:30')
    ) {
      setError('Enter a title and an end time after the start time.');
      return;
    }
    setBusy(true);
    try {
      const body = {
        ...data,
        start: toISO(data.start),
        end: toISO(data.end),
        employee_id: employee,
        version: initial.version,
      };
      const response = initial.id
        ? await api.put('/calendar/events/' + initial.id, body)
        : await api.post('/calendar/events', body);
      onSaved(response.data.data);
    } catch (e) {
      setError(
        e.response?.data?.message || 'Meeting could not be saved. Your changes are still here.'
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Dialog
        open={Boolean(initial)}
        onClose={close}
        maxWidth="md"
        fullWidth
        slotProps={{
          paper: { sx: { borderRadius: 3, maxHeight: '92dvh', m: 2, width: 'calc(100% - 32px)' } },
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, pr: 7 }}>
          {initial?.id ? 'Edit meeting' : 'Create meeting'}
          <Typography sx={{ fontSize: '.78rem', color: '#64748B', mt: 0.5 }}>
            Book once. Shared calendars use the same meeting. All times are IST.
          </Typography>
          <IconButton
            aria-label="Close meeting form"
            onClick={close}
            sx={{ position: 'absolute', right: 12, top: 12 }}
          >
            <Close />
          </IconButton>
        </DialogTitle>
        {data && (
          <Box component="form" onSubmit={save}>
            <DialogContent dividers sx={{ maxHeight: '65dvh' }}>
              {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {error}
                </Alert>
              )}
              <Box
                sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}
              >
                <TextField
                  label="Title"
                  required
                  value={data.title}
                  onChange={(e) => change('title', e.target.value)}
                  slotProps={{ htmlInput: { maxLength: 180 } }}
                  sx={{ gridColumn: '1 / -1' }}
                />
                <TextField
                  type="datetime-local"
                  label="Start (IST)"
                  required
                  value={data.start}
                  onChange={(e) => change('start', e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
                <TextField
                  type="datetime-local"
                  label="End (IST)"
                  required
                  value={data.end}
                  onChange={(e) => change('end', e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
                <TextField
                  label="Location / meeting link"
                  value={data.location}
                  onChange={(e) => change('location', e.target.value)}
                  slotProps={{ htmlInput: { maxLength: 600 } }}
                />
                <TextField
                  select
                  label="Reminder"
                  value={data.reminder_minutes === null ? 'none' : data.reminder_minutes}
                  onChange={(e) =>
                    change(
                      'reminder_minutes',
                      e.target.value === 'none' ? null : Number(e.target.value)
                    )
                  }
                >
                  <MenuItem value="none">No reminder</MenuItem>
                  {[5, 15, 30, 60].map((m) => (
                    <MenuItem value={m} key={m}>
                      {m} minutes before
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
              <Typography sx={{ fontWeight: 800, fontSize: '.85rem', mt: 2.5, mb: 1 }}>
                Add guests ({data.guests.length}/30)
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
                {data.guests.map((g, i) => (
                  <Chip
                    key={g.kind + ':' + g.id + ':' + g.email}
                    label={`${g.name || g.email} · ${g.kind}`}
                    onDelete={() =>
                      change(
                        'guests',
                        data.guests.filter((_, j) => i !== j)
                      )
                    }
                  />
                ))}
              </Box>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '160px 1fr auto' },
                  gap: 1,
                }}
              >
                <TextField
                  select
                  size="small"
                  label="Guest type"
                  value={kind}
                  onChange={(e) => {
                    setKind(e.target.value);
                    setQuery('');
                  }}
                >
                  {[
                    ['employee', 'Employee'],
                    ['lead', 'Lead'],
                    ['customer', 'Customer'],
                    ['email', 'External email'],
                  ].map(([v, label]) => (
                    <MenuItem key={v} value={v}>
                      {label}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  size="small"
                  label={kind === 'email' ? 'External email' : 'Search name or email'}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {kind === 'email' && (
                  <Button
                    variant="outlined"
                    startIcon={<Add />}
                    onClick={() => {
                      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(query)) {
                        setError('Enter a valid external email.');
                        return;
                      }
                      add({ kind: 'email', email: query.toLowerCase(), name: query.toLowerCase() });
                    }}
                  >
                    Add
                  </Button>
                )}
              </Box>
              {searching && <CircularProgress size={18} sx={{ mt: 1 }} />}
              {results.length > 0 && (
                <Box
                  role="listbox"
                  aria-label="Guest search results"
                  sx={{
                    maxHeight: 180,
                    overflow: 'auto',
                    mt: 1,
                    border: '1px solid #E2E8F0',
                    borderRadius: 2,
                  }}
                >
                  {results.map((g) => (
                    <Button
                      key={g.kind + g.id}
                      role="option"
                      disabled={g.kind !== 'employee' && !g.email}
                      sx={{
                        display: 'block',
                        width: '100%',
                        textAlign: 'left',
                        p: 1.25,
                        color: '#334155',
                        borderRadius: 0,
                      }}
                      onClick={() => add(g)}
                    >
                      {g.name}
                      <Typography
                        component="span"
                        sx={{ fontSize: '.74rem', ml: 1, color: '#64748B' }}
                      >
                        {g.email || 'No email — internal calendar and bell only'}
                      </Typography>
                    </Button>
                  ))}
                </Box>
              )}
              <Typography sx={{ fontSize: '.73rem', color: '#64748B', mt: 1 }}>
                Employees receive calendar access and bell notifications. External guests receive
                email only; no CRM access or RSVP is created.
              </Typography>
              <Typography sx={{ fontWeight: 800, fontSize: '.85rem', mt: 2.5, mb: 1 }}>
                Event colour
              </Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                {eventColors.map((color) => (
                  <IconButton
                    key={color}
                    aria-label={`Event colour ${color}`}
                    aria-pressed={data.color === color}
                    onClick={() => change('color', color)}
                    sx={{
                      width: 34,
                      height: 34,
                      bgcolor: color,
                      border: data.color === color ? '3px solid #0F172A' : '3px solid white',
                      '&:hover': { bgcolor: color, opacity: 0.8 },
                    }}
                  />
                ))}
              </Box>
              <TextField
                label="Description / agenda"
                multiline
                minRows={3}
                value={data.description}
                onChange={(e) => change('description', e.target.value)}
                slotProps={{ htmlInput: { maxLength: 5000 } }}
                fullWidth
                sx={{ mt: 2.5 }}
              />
            </DialogContent>
            <DialogActions sx={{ p: 2, gap: 1, flexWrap: 'wrap' }}>
              {discard ? (
                <>
                  <Typography sx={{ width: '100%', fontSize: '.8rem' }}>
                    Discard unsaved meeting changes?
                  </Typography>
                  <Button
                    key="keep-editing"
                    type="button"
                    variant="outlined"
                    onClick={(e) => {
                      e.preventDefault();
                      setDiscard(false);
                    }}
                  >
                    Keep editing
                  </Button>
                  <Button
                    variant="contained"
                    onClick={() => {
                      setDiscard(false);
                      onClose();
                    }}
                  >
                    Discard
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    key="cancel-edit"
                    type="button"
                    onClick={close}
                    disabled={busy}
                    variant="outlined"
                  >
                    Cancel
                  </Button>
                  <Button
                    key="save-meeting"
                    type="submit"
                    disabled={busy}
                    variant="contained"
                    disableElevation
                    sx={{ bgcolor: '#C2410C', '&:hover': { bgcolor: '#9A3412' } }}
                  >
                    {busy ? 'Saving…' : initial?.id ? 'Save changes' : 'Book meeting'}
                  </Button>
                </>
              )}
            </DialogActions>
          </Box>
        )}
      </Dialog>
    </>
  );
}
