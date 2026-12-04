import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  IconButton,
  Tooltip,
  TextField,
  MenuItem,
  Alert,
  Chip,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControlLabel,
  Switch,
} from '@mui/material';
import CalendarMonthOutlined from '@mui/icons-material/CalendarMonthOutlined';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import OpenInFull from '@mui/icons-material/OpenInFull';
import Refresh from '@mui/icons-material/Refresh';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import EditOutlined from '@mui/icons-material/EditOutlined';
import ArrowBack from '@mui/icons-material/ArrowBack';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { homePath, workspacePrefix } from '../../utils/portalRoles';
import api from '../../api/axios';
import CalendarGrid from './CalendarGrid';
import MeetingForm from './MeetingForm';
import { dayKey, range, step, dateLabel, clock, slotValue, toISO, itemColor } from './calendarTime';
const orange = '#C2410C';
function validDay(value) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value || '') &&
    !Number.isNaN(Date.parse(value + 'T12:00:00Z')) &&
    new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) === value
  );
}
function Detail({ label, children }) {
  return (
    <Box>
      <Typography sx={{ fontSize: '.74rem', fontWeight: 800, color: '#64748B', mb: 0.5 }}>
        {label}
      </Typography>
      <Typography
        component="div"
        sx={{ fontSize: '.85rem', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}
      >
        {children || 'Not recorded'}
      </Typography>
    </Box>
  );
}
export default function CalendarWorkspace({ compact = false }) {
  const { user } = useAuth(),
    navigate = useNavigate(),
    [params, setParams] = useSearchParams();
  const admin = Number(user?.role_id) === 1,
    key = 'crm-calendar-selection:' + user?.id;
  const initial = useMemo(() => {
    let saved = {};
    try {
      saved = JSON.parse(sessionStorage.getItem(key) || '{}');
    } catch {}
    return {
      date: (!compact && params.get('date')) || saved.date,
      view: (!compact && params.get('view')) || saved.view,
      employee: (!compact && params.get('employee')) || saved.employee,
    };
  }, []);
  const [date, setDate] = useState(validDay(initial.date) ? initial.date : dayKey()),
    [view, setView] = useState(
      ['day', 'week', 'month'].includes(initial.view) ? initial.view : 'month'
    ),
    [employee, setEmployee] = useState(
      admin && /^\d+$/.test(String(initial.employee)) ? String(initial.employee) : String(user.id)
    ),
    [employees, setEmployees] = useState([]),
    [items, setItems] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [refresh, setRefresh] = useState(0),
    [fullDay, setFullDay] = useState(false),
    [truncated, setTruncated] = useState(false),
    [form, setForm] = useState(null),
    [selected, setSelected] = useState(null),
    [detail, setDetail] = useState(null),
    [detailsLoading, setDetailsLoading] = useState(false),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [detailError, setDetailError] = useState('');
  const period = useMemo(() => range(date, view), [date, view]);
  const reload = useCallback(() => setRefresh((v) => v + 1), []);
  useEffect(() => {
    const onFocus = () => reload(),
      timer = setInterval(() => {
        if (document.visibilityState !== 'hidden') reload();
      }, 30000);
    window.addEventListener('focus', onFocus);
    window.addEventListener('crm-calendar-updated', onFocus);
    window.addEventListener('lead-activity-updated', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('crm-calendar-updated', onFocus);
      window.removeEventListener('lead-activity-updated', onFocus);
    };
  }, [reload]);
  useEffect(() => {
    sessionStorage.setItem(key, JSON.stringify({ date, view, employee }));
    if (!compact) {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set('date', date);
          next.set('view', view);
          if (admin && employee !== String(user.id)) next.set('employee', employee);
          else next.delete('employee');
          return next;
        },
        { replace: true }
      );
    }
  }, [date, view, employee]);
  useEffect(() => {
    if (!admin) return;
    let active = true;
    api
      .get('/calendar/employees')
      .then((r) => {
        if (active) setEmployees(Array.isArray(r.data.data) ? r.data.data : []);
      })
      .catch(() => {
        if (active) setError('Employee list could not load. Use Refresh to retry.');
      });
    return () => {
      active = false;
    };
  }, [admin, refresh]);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    api
      .get('/calendar/schedule', {
        params: { ...period, employee_id: employee },
        signal: controller.signal,
      })
      .then((r) => {
        if (active) {
          setItems(Array.isArray(r.data.items) ? r.data.items : []);
          setTruncated(r.data.truncated);
          setError('');
        }
      })
      .catch((e) => {
        if (active && e.code !== 'ERR_CANCELED') {
          setItems([]);
          setError(e.response?.data?.message || 'Schedule could not load. Please refresh.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [period.from, period.to, employee, refresh]);
  const deepEvent = !compact ? params.get('event') : null;
  useEffect(() => {
    if (deepEvent) setSelected({ id: deepEvent, kind: 'meeting' });
  }, [deepEvent]);
  useEffect(() => {
    if (!selected) {
      setDetail(null);
      setDetailsLoading(false);
      return;
    }
    setDetailError('');
    if (selected.kind !== 'meeting') {
      setDetail(selected);
      setDetailsLoading(false);
      return;
    }
    let active = true;
    setDetailsLoading(true);
    setDetail(null);
    api
      .get('/calendar/events/' + selected.id)
      .then((r) => {
        if (active) setDetail(r.data.data);
      })
      .catch((e) => {
        if (active) setDetailError(e.response?.data?.message || 'Meeting details could not load.');
      })
      .finally(() => {
        if (active) setDetailsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selected, refresh]);
  const closeDetails = () => {
    setConfirm(false);
    setSelected(null);
    if (!compact)
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete('event');
          return next;
        },
        { replace: true }
      );
  };
  const create = (start) => {
    const at = toISO(start || slotValue(date, 600));
    setForm({ start: at, end: new Date(Date.parse(at) + 3600000).toISOString() });
  };
  const onDay = (day) => {
    setDate(day);
    setView('day');
  };
  const changed = () => {
    reload();
    window.dispatchEvent(new Event('crm-calendar-updated'));
  };
  const complete = async () => {
    setBusy(true);
    try {
      await api.post('/calendar/followups/' + detail.lead_id + '/complete', {
        scheduled_at: detail.scheduled_at,
      });
      closeDetails();
      changed();
    } catch (e) {
      setDetailError(e.response?.data?.message || 'Could not complete follow-up.');
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    setBusy(true);
    try {
      await api.post('/calendar/events/' + detail.id + '/cancel', { version: detail.version });
      setConfirm(false);
      closeDetails();
      changed();
    } catch (e) {
      setDetailError(e.response?.data?.message || 'Cancellation failed.');
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };
  const retry = async () => {
    setBusy(true);
    try {
      await api.post('/calendar/events/' + detail.id + '/retry');
      reload();
    } catch (e) {
      setDetailError(e.response?.data?.message || 'Retry failed.');
    } finally {
      setBusy(false);
    }
  };
  const btn = {
    border: '1px solid #CBD5E1',
    borderRadius: 2,
    textTransform: 'none',
    minHeight: 36,
    fontSize: '.78rem',
    fontWeight: 700,
    color: '#475569',
    whiteSpace: 'nowrap',
    boxShadow: 'none',
  };
  const label =
    view === 'month'
      ? dateLabel(date, { month: 'long', year: 'numeric' })
      : view === 'week'
        ? `${dateLabel(period.from)} – ${dateLabel(step(period.from, 'day', 6))}`
        : dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const prefix =
    Number(user.role_id) === 3
      ? '/sales'
      : Number(user.role_id) === 4
        ? '/engineer'
        : workspacePrefix(user);
  const openLead = () => navigate(`${prefix}/leads/${detail.lead_id}/view`);
  const openTask = () => navigate('/calendar/tasks/' + detail.source_id);
  return (
    <Box
      sx={{
        p: compact ? 0 : { xs: 2, md: 3 },
        minWidth: 0,
        '& .MuiButton-root': { textTransform: 'none' },
        '& .MuiIconButton-root': { borderRadius: 2 },
      }}
    >
      <Paper
        variant="outlined"
        sx={{ borderRadius: 3, overflow: 'hidden', borderColor: '#DFE5EF' }}
      >
        <Box sx={{ p: { xs: 1.5, md: 2 }, borderBottom: '1px solid #EDF2F7' }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1.5,
              flexWrap: 'wrap',
            }}
          >
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CalendarMonthOutlined sx={{ color: orange }} />
                <Typography sx={{ fontSize: compact ? '1rem' : '1.2rem', fontWeight: 800 }}>
                  {compact ? 'Calendar & schedule' : 'Calendar'}
                </Typography>
              </Box>
              <Typography sx={{ fontSize: '.75rem', color: '#64748B', mt: 0.5 }}>
                Meetings, follow-ups and task deadlines · IST
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {!compact && (
                <Button sx={btn} startIcon={<ArrowBack />} onClick={() => navigate(homePath(user))}>
                  Dashboard
                </Button>
              )}
              <Button
                sx={{ ...btn, color: orange, borderColor: '#FDBA74', bgcolor: '#FFF7ED' }}
                startIcon={<Add />}
                onClick={() => create()}
              >
                Create event
              </Button>
              {compact && (
                <Button
                  sx={btn}
                  startIcon={<OpenInFull />}
                  onClick={() =>
                    navigate(`/calendar?date=${date}&view=${view}&employee=${employee}`)
                  }
                >
                  Expand view
                </Button>
              )}
            </Box>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mt: 2 }}>
            <Box
              sx={{
                display: 'flex',
                gap: 0.5,
                p: 0.4,
                bgcolor: '#F1F5F9',
                border: '1px solid #E2E8F0',
                borderRadius: 2,
              }}
            >
              {['day', 'week', 'month'].map((v) => (
                <Button
                  key={v}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  sx={{
                    minWidth: 50,
                    px: 1.25,
                    py: 0.5,
                    fontSize: '.75rem',
                    fontWeight: 700,
                    color: view === v ? orange : '#64748B',
                    bgcolor: view === v ? 'white' : 'transparent',
                    border: view === v ? '1px solid #FED7AA' : '1px solid transparent',
                    borderRadius: 1.5,
                  }}
                >
                  {v[0].toUpperCase() + v.slice(1)}
                </Button>
              ))}
            </Box>
            <Button sx={btn} onClick={() => setDate(dayKey())}>
              Today
            </Button>
            <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0 }}>
              <Tooltip title="Previous period">
                <IconButton
                  aria-label="Previous period"
                  sx={{ border: '1px solid #CBD5E1' }}
                  onClick={() => setDate((v) => step(v, view, -1))}
                >
                  <ChevronLeft fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Next period">
                <IconButton
                  aria-label="Next period"
                  sx={{ border: '1px solid #CBD5E1' }}
                  onClick={() => setDate((v) => step(v, view, 1))}
                >
                  <ChevronRight fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
            <TextField
              type="date"
              size="small"
              label="Calendar date"
              value={date}
              onChange={(e) => {
                if (validDay(e.target.value)) setDate(e.target.value);
              }}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: 160 }}
            />
            {admin && (
              <TextField
                select
                size="small"
                label="Employee calendar"
                value={employee}
                onChange={(e) => setEmployee(e.target.value)}
                sx={{ minWidth: 160, maxWidth: 240 }}
              >
                <MenuItem value={String(user.id)}>My calendar</MenuItem>
                {employees
                  .filter((e) => Number(e.id) !== Number(user.id))
                  .map((e) => (
                    <MenuItem key={e.id} value={String(e.id)}>
                      {e.full_name}
                    </MenuItem>
                  ))}
              </TextField>
            )}
            <Tooltip title="Refresh schedule">
              <IconButton
                aria-label="Refresh schedule"
                onClick={reload}
                sx={{ border: '1px solid #CBD5E1' }}
              >
                <Refresh fontSize="small" />
              </IconButton>
            </Tooltip>
            {view !== 'month' && (
              <FormControlLabel
                sx={{ m: 0, '& .MuiFormControlLabel-label': { fontSize: '.75rem' } }}
                control={
                  <Switch
                    size="small"
                    checked={fullDay}
                    onChange={(e) => setFullDay(e.target.checked)}
                  />
                }
                label="Show full day"
              />
            )}
          </Box>
          <Typography sx={{ fontWeight: 800, fontSize: '.9rem', mt: 1.5 }}>{label}</Typography>
          {admin && employee === String(user.id) && (
            <Typography sx={{ fontSize: '.72rem', color: '#64748B', mt: 0.5 }}>
              Your meetings and tasks, with all company lead follow-ups. Select an employee to
              filter their schedule.
            </Typography>
          )}
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mt: 1 }}>
            {[
              ['Meetings', '#2563EB'],
              ['Follow-ups', '#B45309'],
              ['Task deadlines', '#7C3AED'],
              ['Completed', '#059669'],
            ].map(([title, color]) => (
              <Box
                key={title}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.6,
                  fontSize: '.68rem',
                  color: '#64748B',
                }}
              >
                <Box sx={{ width: 8, height: 8, bgcolor: color, borderRadius: 1 }} />
                {title}
              </Box>
            ))}
          </Box>
        </Box>
        {error && (
          <Alert severity="error" sx={{ m: 2 }}>
            {error}
          </Alert>
        )}
        {truncated && (
          <Alert severity="warning" sx={{ m: 2 }}>
            This period has many records. Select a narrower Day or Week view to see the remaining
            entries.
          </Alert>
        )}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'minmax(0,1fr)',
              lg: compact ? 'minmax(0,2fr) minmax(260px,1fr)' : 'minmax(0,3fr) minmax(280px,1fr)',
            },
            minWidth: 0,
          }}
        >
          <Box
            sx={{ minWidth: 0, position: 'relative', opacity: loading ? 0.6 : 1 }}
            aria-busy={loading}
          >
            {loading && (
              <Box sx={{ position: 'absolute', top: 8, right: 8, zIndex: 5 }}>
                <CircularProgress size={20} />
              </Box>
            )}
            <CalendarGrid
              {...{
                date,
                view,
                items,
                compact,
                fullDay,
                onDay,
                onCreate: create,
                onItem: setSelected,
              }}
            />
          </Box>
          <Box
            sx={{
              p: 2,
              borderLeft: { lg: '1px solid #E2E8F0' },
              borderTop: { xs: '1px solid #E2E8F0', lg: 0 },
              minWidth: 0,
            }}
          >
            <Typography sx={{ fontWeight: 800, fontSize: '.9rem' }}>
              Schedule details{' '}
              <Chip
                size="small"
                label={items.length}
                sx={{ ml: 0.5, height: 22, fontSize: '.7rem' }}
              />
            </Typography>
            <Typography sx={{ fontSize: '.72rem', color: '#64748B', mt: 0.5, mb: 1.5 }}>
              For the selected {view}. Reporting filters do not change this schedule.
            </Typography>
            <Box sx={{ maxHeight: compact ? 450 : 720, overflowY: 'auto' }}>
              {!loading && !items.length && (
                <Box sx={{ py: 4, textAlign: 'center', fontSize: '.82rem', color: '#64748B' }}>
                  No scheduled items in this period.
                </Box>
              )}
              {items.map((item) => (
                <Button
                  key={item.id}
                  onClick={() => setSelected(item)}
                  sx={{
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    mb: 1,
                    p: 1.25,
                    border: '1px solid #E2E8F0',
                    borderLeft: `3px solid ${itemColor(item)}`,
                    borderRadius: 2,
                    color: '#334155',
                  }}
                >
                  <Typography sx={{ fontSize: '.8rem', fontWeight: 750, overflowWrap: 'anywhere' }}>
                    {item.title}
                  </Typography>
                  <Typography sx={{ fontSize: '.71rem', color: '#64748B', mt: 0.5 }}>
                    {dateLabel(dayKey(item.start))} ·{' '}
                    {item.time_unspecified ? 'Time not recorded' : clock(item.start)}
                  </Typography>
                  <Typography sx={{ fontSize: '.68rem', color: itemColor(item), mt: 0.5 }}>
                    {item.kind === 'meeting'
                      ? 'Meeting'
                      : item.kind === 'task'
                        ? 'Task deadline'
                        : item.status === 'Completed'
                          ? 'Completed follow-up'
                          : 'Follow-up'}
                  </Typography>
                </Button>
              ))}
            </Box>
          </Box>
        </Box>
      </Paper>
      {form && (
        <MeetingForm
          initial={form}
          employee={employee}
          onClose={() => setForm(null)}
          onSaved={(row) => {
            setForm(null);
            setSelected(row);
            changed();
          }}
        />
      )}
      {selected && (
        <Dialog
          open
          onClose={() => !busy && closeDetails()}
          maxWidth="sm"
          fullWidth
          slotProps={{ paper: { sx: { borderRadius: 3, maxHeight: '90dvh' } } }}
        >
          <DialogTitle sx={{ fontWeight: 800, pr: 7 }}>
            {selected?.kind === 'meeting'
              ? 'Meeting details'
              : selected?.kind === 'task'
                ? 'Task deadline'
                : 'Follow-up details'}
            <IconButton
              aria-label="Close schedule details"
              onClick={closeDetails}
              disabled={busy}
              sx={{ position: 'absolute', right: 12, top: 12 }}
            >
              <Close />
            </IconButton>
          </DialogTitle>
          <DialogContent dividers>
            {detailError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {detailError}
              </Alert>
            )}
            {detailsLoading ? (
              <CircularProgress size={24} />
            ) : (
              detail && (
                <>
                  <Typography sx={{ fontWeight: 800, fontSize: '1.1rem', mb: 2 }}>
                    {detail.title}
                  </Typography>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                      gap: 2,
                    }}
                  >
                    <Detail label="Starts (IST)">
                      {dateLabel(dayKey(detail.start))} · {clock(detail.start)}
                    </Detail>
                    <Detail label={detail.kind === 'meeting' ? 'Ends (IST)' : 'Status'}>
                      {detail.kind === 'meeting'
                        ? `${dateLabel(dayKey(detail.end))} · ${clock(detail.end)}`
                        : detail.status}
                    </Detail>
                    {detail.kind === 'meeting' ? (
                      <>
                        <Detail label="Organizer">{detail.organizer_name}</Detail>
                        <Detail label="Location / link">{detail.location}</Detail>
                        <Detail label="Created by">{detail.created_by_name}</Detail>
                        <Detail label="Updated by">{detail.updated_by_name}</Detail>
                        <Detail label="Meeting status">{detail.status}</Detail>
                        <Detail label="Reminder">
                          {detail.reminder_minutes === null
                            ? 'No reminder'
                            : `${detail.reminder_minutes} minutes before`}
                        </Detail>
                      </>
                    ) : (
                      <>
                        <Detail label="Created by">
                          {detail.created_by_name || String(detail.created_by || 'Not recorded')}
                        </Detail>
                        {detail.kind === 'task' && (
                          <Detail label="Next action">{detail.next_action}</Detail>
                        )}
                      </>
                    )}
                  </Box>
                  <Box sx={{ mt: 2 }}>
                    <Detail label={detail.kind === 'meeting' ? 'Agenda' : 'Note'}>
                      {detail.description || detail.note}
                    </Detail>
                  </Box>
                  {detail.kind === 'meeting' && (
                    <>
                      <Typography sx={{ fontSize: '.78rem', fontWeight: 800, mt: 2, mb: 1 }}>
                        Participants
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                        {detail.guests?.map((g) => (
                          <Chip key={g.guest_key} size="small" label={`${g.name} · ${g.kind}`} />
                        ))}
                      </Box>
                      <Typography sx={{ fontSize: '.78rem', fontWeight: 800, mt: 2, mb: 1 }}>
                        Communication status
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                        {detail.delivery?.map((j) => (
                          <Chip
                            key={j.channel + j.state}
                            size="small"
                            label={`${j.channel}: ${j.state === 'sent' && j.channel === 'email' ? 'SMTP accepted' : j.state} ${j.total}`}
                            variant="outlined"
                          />
                        ))}
                      </Box>
                      <Typography sx={{ fontSize: '.7rem', color: '#64748B', mt: 1 }}>
                        Queued emails are not delivered emails. SMTP accepted means the mail server
                        accepted the message, not that the recipient accepted the invitation.
                      </Typography>
                    </>
                  )}
                  {detail.kind === 'followup' && (
                    <Alert severity="info" sx={{ mt: 2, fontSize: '.75rem' }}>
                      The 30-minute block is for display only. Time and notes are managed in the
                      original lead.
                    </Alert>
                  )}
                </>
              )
            )}
          </DialogContent>
          <DialogActions sx={{ p: 2, flexWrap: 'wrap', gap: 1 }}>
            {confirm ? (
              <>
                <Typography sx={{ width: '100%', fontSize: '.85rem', mb: 1 }}>
                  Cancel this meeting for all participants? Cancellation notifications and emails
                  will be queued.
                </Typography>
                <Button sx={btn} disabled={busy} onClick={() => setConfirm(false)}>
                  Keep meeting
                </Button>
                <Button variant="contained" disabled={busy} onClick={cancel}>
                  {busy ? 'Cancelling?' : 'Confirm cancellation'}
                </Button>
              </>
            ) : (
              <>
                <Button sx={btn} onClick={closeDetails}>
                  Close
                </Button>
                {detail?.kind === 'meeting' && (
                  <>
                    <Button sx={btn} onClick={reload}>
                      Refresh details
                    </Button>
                    {detail.can_edit && detail.status === 'scheduled' && (
                      <>
                        <Button
                          sx={btn}
                          startIcon={<EditOutlined />}
                          onClick={() => {
                            setForm(detail);
                            closeDetails();
                          }}
                        >
                          Edit meeting
                        </Button>
                        <Button
                          sx={{ ...btn, color: '#DC2626', borderColor: '#FECACA' }}
                          onClick={() => setConfirm(true)}
                        >
                          Cancel meeting
                        </Button>
                      </>
                    )}
                    {detail.can_edit &&
                      detail.delivery?.some(
                        (j) => j.channel === 'email' && j.state === 'failed'
                      ) && (
                        <Button sx={btn} disabled={busy} onClick={retry}>
                          Retry failed emails
                        </Button>
                      )}
                  </>
                )}
                {detail?.kind === 'followup' && (
                  <>
                    <Button sx={btn} onClick={openLead}>
                      Open lead
                    </Button>
                    {detail.can_complete && (
                      <Button variant="contained" disabled={busy} onClick={complete}>
                        Mark completed
                      </Button>
                    )}
                  </>
                )}
                {detail?.kind === 'task' && (
                  <Button sx={btn} onClick={openTask}>
                    Open task workspace
                  </Button>
                )}
              </>
            )}
          </DialogActions>
        </Dialog>
      )}
    </Box>
  );
}
