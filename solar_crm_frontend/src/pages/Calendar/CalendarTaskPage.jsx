import React, { useEffect, useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  Alert,
  CircularProgress,
  Checkbox,
  TextField,
  IconButton,
  Chip,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import ArrowBack from '@mui/icons-material/ArrowBack';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';
import { workspacePrefix } from '../../utils/portalRoles';
import { ActionDialog } from '../Engineer/field/FieldWorkspace';
import { dateLabel } from './calendarTime';
export default function CalendarTaskPage() {
  const { id } = useParams(),
    { user } = useAuth(),
    navigate = useNavigate();
  const [task, setTask] = useState(null),
    [checklist, setChecklist] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get('/calendar/tasks/' + id)
      .then((r) => {
        if (active) {
          setTask(r.data.data);
          setChecklist(r.data.data.checklist);
          setError('');
        }
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || 'Task could not load.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, refresh]);
  const checklistReadonly =
    task && ['Completed', 'Cancelled'].includes(task.status) && Number(user.role_id) !== 1;
  const dirty = task && JSON.stringify(checklist) !== JSON.stringify(task.checklist);
  useEffect(() => {
    if (!dirty) return;
    const fn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', fn);
    return () => window.removeEventListener('beforeunload', fn);
  }, [dirty]);
  const leave = (path) => {
    if (!dirty || window.confirm('Discard unsaved checklist changes?')) navigate(path);
  };
  const save = async () => {
    setBusy(true);
    try {
      await api.put('/calendar/tasks/' + id + '/checklist', { version: task.version, checklist });
      setRefresh((v) => v + 1);
      window.dispatchEvent(new Event('crm-calendar-updated'));
    } catch (e) {
      setError(e.response?.data?.message || 'Checklist could not save.');
    } finally {
      setBusy(false);
    }
  };
  const prefix = Number(user.role_id) === 4 ? '/engineer' : workspacePrefix(user);
  const source =
    task?.resource_type === 'project'
      ? `${prefix}/projects/${task.resource_id}`
      : Number(user.role_id) === 4
        ? `/engineer/surveys/${task?.resource_id}`
        : `${prefix}/leads/${task?.survey_lead_id}/view`;
  const button = {
    border: '1px solid #CBD5E1',
    borderRadius: 2,
    textTransform: 'none',
    color: '#475569',
  };
  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1100, mx: 'auto' }}>
      <Button
        sx={{ ...button, mb: 2 }}
        startIcon={<ArrowBack />}
        onClick={() => leave('/calendar')}
      >
        Back to calendar
      </Button>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {loading ? (
        <CircularProgress size={26} />
      ) : (
        task && (
          <>
            <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, mb: 2 }}>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', mb: 2 }}>
                <Typography sx={{ fontSize: '1.2rem', fontWeight: 800, flex: 1 }}>
                  {task.title}
                </Typography>
                <Chip
                  label={task.status}
                  color={task.status === 'Completed' ? 'success' : 'default'}
                  size="small"
                />
              </Box>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 2,
                  fontSize: '.85rem',
                }}
              >
                {[
                  ['Assigned to', task.assigned_to_name],
                  ['Created by', task.created_by_name],
                  [
                    'Due (IST)',
                    dateLabel(task.due_date) + ' · ' + String(task.due_time).slice(0, 5),
                  ],
                  ['Type / priority', [task.kind, task.priority].filter(Boolean).join(' · ')],
                  ['Next action', task.next_action],
                  ['Latest remarks', task.note],
                ].map(([label, value]) => (
                  <Box key={label}>
                    <Typography
                      sx={{ fontWeight: 800, fontSize: '.75rem', color: '#64748B', mb: 0.5 }}
                    >
                      {label}
                    </Typography>
                    <Typography
                      sx={{ fontSize: '.85rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                    >
                      {value || 'Not recorded'}
                    </Typography>
                  </Box>
                ))}
              </Box>
              <Box sx={{ display: 'flex', gap: 1, mt: 2.5, flexWrap: 'wrap' }}>
                {task.can_edit && (
                  <Button
                    sx={{ ...button, color: '#C2410C', borderColor: '#FDBA74' }}
                    startIcon={<EditOutlined />}
                    onClick={() => {
                      if (dirty) {
                        setError('Save or reset checklist changes before updating the outcome.');
                        return;
                      }
                      setEditing(true);
                    }}
                  >
                    Update task outcome
                  </Button>
                )}
                <Button sx={button} onClick={() => leave(source)}>
                  Open project / survey records
                </Button>
                <Button
                  sx={button}
                  onClick={() => {
                    if (!dirty || window.confirm('Discard checklist edits and refresh?'))
                      setRefresh((v) => v + 1);
                  }}
                >
                  Refresh task
                </Button>
              </Box>
            </Paper>
            <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: 3 }}>
              <Typography sx={{ fontWeight: 800, mb: 0.5 }}>Task checklist</Typography>
              <Typography sx={{ fontSize: '.78rem', color: '#64748B', mb: 2 }}>
                Saved on the original task. Checking items does not replace evidence approval or
                automatically close the task.
              </Typography>
              {checklist.map((row, index) => (
                <Box key={index} sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1 }}>
                  <Checkbox
                    slotProps={{ input: { 'aria-label': `Complete checklist item ${index + 1}` } }}
                    disabled={busy || checklistReadonly}
                    checked={row.done}
                    onChange={(e) =>
                      setChecklist((v) =>
                        v.map((r, i) => (i === index ? { ...r, done: e.target.checked } : r))
                      )
                    }
                  />
                  <TextField
                    size="small"
                    fullWidth
                    label={`Checklist item ${index + 1}`}
                    disabled={busy || checklistReadonly}
                    value={row.label}
                    onChange={(e) =>
                      setChecklist((v) =>
                        v.map((r, i) => (i === index ? { ...r, label: e.target.value } : r))
                      )
                    }
                    slotProps={{ htmlInput: { maxLength: 180 } }}
                  />
                  <IconButton
                    disabled={busy || checklistReadonly}
                    aria-label={`Remove checklist item ${index + 1}`}
                    onClick={() => setChecklist((v) => v.filter((_, i) => i !== index))}
                  >
                    <DeleteOutline />
                  </IconButton>
                </Box>
              ))}
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 2 }}>
                <Button
                  sx={button}
                  startIcon={<Add />}
                  disabled={checklist.length >= 50 || busy || checklistReadonly}
                  onClick={() => setChecklist((v) => [...v, { label: '', done: false }])}
                >
                  Add checklist item
                </Button>
                <Button
                  variant="contained"
                  disabled={!dirty || busy || checklistReadonly}
                  onClick={save}
                  disableElevation
                  sx={{ bgcolor: '#C2410C' }}
                >
                  {busy ? 'Saving…' : 'Save checklist'}
                </Button>
                <Button
                  sx={button}
                  disabled={!dirty || busy || checklistReadonly}
                  onClick={() => setChecklist(task.checklist)}
                >
                  Reset changes
                </Button>
              </Box>
            </Paper>
            {editing && (
              <ActionDialog
                dialog={{ type: 'task', task }}
                resource={null}
                resourceType={task.resource_type}
                engineers={[]}
                coordinator={[1, 2].includes(Number(user.role_id))}
                onClose={() => setEditing(false)}
                onSaved={() => {
                  setEditing(false);
                  setRefresh((v) => v + 1);
                  window.dispatchEvent(new Event('crm-calendar-updated'));
                }}
              />
            )}
          </>
        )
      )}
    </Box>
  );
}
