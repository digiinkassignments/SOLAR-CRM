import React, { useEffect, useState } from 'react';
import {
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Drawer,
  Grid,
  IconButton,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  Call as CallIcon,
  Close as CloseIcon,
  Description as DescriptionIcon,
  EventRepeat as RescheduleIcon,
  MoreVert as MoreVertIcon,
  ReceiptLong as QuoteIcon,
  WhatsApp as WhatsAppIcon,
} from '@mui/icons-material';
import api from '../../api/axios';
import LeadActivityPanel from './LeadActivityPanel';
import { formatStepDateTime, getInitials, getStageInfo } from './AllLeadsTable';

const PIPELINE_STAGES = [
  'New',
  'Contacted',
  'Qualified',
  'Survey Scheduled',
  'Survey Done',
  'Quotation',
  'Negotiation',
  'Won',
];

export default function LeadDetailDrawer({
  open,
  lead,
  userId,
  onClose,
  onCall,
  onWhatsApp,
  onCreateQuotation,
  onReschedule,
  onScheduleSurvey,
  onOpenMenu,
  onLeadUpdated,
}) {
  const [tab, setTab] = useState(0);
  const [detail, setDetail] = useState(null);
  const [logs, setLogs] = useState([]);
  const [totalUpdates, setTotalUpdates] = useState(0);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [showEarlier, setShowEarlier] = useState(false);
  const [updateText, setUpdateText] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  useEffect(() => {
    if (!open || !lead?.id) return;
    setTab(0);
    setShowEarlier(false);
    setUpdateText('');
    let active = true;
    setLoadingDetail(true);

    Promise.all([
      api.get(`/leads/${lead.id}`).catch(() => null),
      api.get(`/leads/${lead.id}/logs`, { params: { filter: 'all', page: 1, limit: 10 } }).catch(() => null),
    ]).then(([leadRes, logsRes]) => {
      if (!active) return;
      if (leadRes?.data?.data) setDetail(leadRes.data.data);
      else setDetail(lead);

      const logsData = logsRes?.data?.data;
      if (logsData?.data) {
        setLogs(logsData.data);
        setTotalUpdates(logsData.total ?? logsData.data.length);
      } else {
        setLogs([]);
        setTotalUpdates(lead.update_count || 0);
      }
      setLoadingDetail(false);
    });

    return () => {
      active = false;
    };
  }, [open, lead]);

  const currentLead = detail || lead;
  if (!currentLead) return null;

  const stage = getStageInfo(currentLead.status);
  const leadCode = currentLead.lead_code || `LD${String(currentLead.id).padStart(6, '0')}`;
  const systemType = currentLead.property_type || currentLead.system_type || currentLead.lead_type || 'Residential';
  const capacityText = currentLead.system_capacity_kw ? `${Number(currentLead.system_capacity_kw).toFixed(2)} kW` : null;
  const typeCapacityLabel = [systemType, capacityText].filter(Boolean).join(' · ');

  const nextStepTitle = currentLead.next_step_title || currentLead.primary_action?.label || (currentLead.next_followup_date ? 'Follow-up' : '');
  const nextStepDate = currentLead.next_step_date || currentLead.next_followup_date || currentLead.followup_date;
  const surveyDate = currentLead.survey_date || currentLead.site_survey?.scheduled_date;
  const surveyNotes = currentLead.survey_notes || currentLead.site_survey?.notes;

  const latestLog = logs[0];
  const earlierLogs = logs.slice(1);
  const earlierCount = Math.max(0, totalUpdates - 1);

  async function handleSaveUpdate() {
    if (!updateText.trim()) return;
    setSavingUpdate(true);
    try {
      await api.post(`/leads/${currentLead.id}/followups`, {
        note: updateText.trim(),
        followup_type: 'Note',
        visibility: 'all',
      });
      setUpdateText('');
      const logsRes = await api.get(`/leads/${currentLead.id}/logs`, { params: { filter: 'all', page: 1, limit: 10 } });
      const logsData = logsRes?.data?.data;
      if (logsData?.data) {
        setLogs(logsData.data);
        setTotalUpdates(logsData.total ?? logsData.data.length);
      }
      onLeadUpdated?.();
    } catch {
      // handled silently or by global interceptor
    } finally {
      setSavingUpdate(false);
    }
  }

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: '100%', sm: 560 },
          maxWidth: '100%',
          bgcolor: '#FFFFFF',
          display: 'flex',
          flexDirection: 'column',
        },
      }}
    >
      {/* HEADER */}
      <Box sx={{ p: 2.5, borderBottom: '1px solid #E2E8F0' }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1.5}>
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
            <Avatar
              sx={{
                width: 44,
                height: 44,
                bgcolor: '#0F172A',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '0.95rem',
              }}
            >
              {getInitials(currentLead.customer_name)}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
                <Typography sx={{ fontWeight: 800, fontSize: '1.05rem', color: '#0F172A' }} noWrap>
                  {currentLead.customer_name || 'Unnamed Lead'}
                </Typography>
                <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748B' }}>
                  {leadCode}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" sx={{ mt: 0.5 }}>
                <Chip
                  label={stage.label}
                  size="small"
                  sx={{
                    height: 22,
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    bgcolor: stage.meta.bg || '#EFF6FF',
                    color: stage.meta.color || '#1D4ED8',
                    border: `1px solid ${stage.meta.border || '#BFDBFE'}`,
                  }}
                />
                {typeCapacityLabel && (
                  <Chip
                    label={typeCapacityLabel}
                    size="small"
                    sx={{
                      height: 22,
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      bgcolor: '#F1F5F9',
                      color: '#334155',
                    }}
                  />
                )}
              </Stack>
            </Box>
          </Stack>

          <Stack direction="row" spacing={0.5}>
            {onOpenMenu && (
              <IconButton
                aria-label="More lead actions"
                onClick={(e) => onOpenMenu(e, currentLead)}
                sx={{ minWidth: 44, minHeight: 44 }}
              >
                <MoreVertIcon fontSize="small" />
              </IconButton>
            )}
            <IconButton
              aria-label="Close lead details"
              onClick={onClose}
              sx={{ minWidth: 44, minHeight: 44 }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        </Stack>

        {/* HEADER ACTIONS */}
        <Stack direction="row" spacing={1} sx={{ mt: 2 }} flexWrap="wrap">
          <Button
            variant="contained"
            size="small"
            startIcon={<CallIcon sx={{ fontSize: 16 }} />}
            onClick={() => onCall?.(currentLead.mobile_number)}
            sx={{
              minHeight: 38,
              textTransform: 'none',
              fontWeight: 700,
              bgcolor: '#0F172A',
              '&:hover': { bgcolor: '#1E293B' },
            }}
          >
            Call now
          </Button>
          <Button
            variant="outlined"
            size="small"
            startIcon={<WhatsAppIcon sx={{ fontSize: 16, color: '#16A34A' }} />}
            onClick={() => onWhatsApp?.(currentLead)}
            sx={{
              minHeight: 38,
              textTransform: 'none',
              fontWeight: 700,
              borderColor: '#CBD5E1',
              color: '#0F172A',
            }}
          >
            WhatsApp
          </Button>
          <Button
            variant="outlined"
            size="small"
            startIcon={<QuoteIcon sx={{ fontSize: 16 }} />}
            onClick={() => onCreateQuotation?.(currentLead)}
            sx={{
              minHeight: 38,
              textTransform: 'none',
              fontWeight: 700,
              borderColor: '#CBD5E1',
              color: '#0F172A',
            }}
          >
            Create quotation
          </Button>
        </Stack>

        {/* PIPELINE (8 segments in 2 rows of 4) */}
        <Box sx={{ mt: 2 }}>
          <Typography sx={{ fontSize: '0.74rem', fontWeight: 700, color: '#475569', mb: 0.75 }}>
            Pipeline · Stage {stage.stageNum} of {stage.totalStages}
          </Typography>
          <Grid container spacing={0.75}>
            {PIPELINE_STAGES.map((s, idx) => {
              const isCurrent = idx + 1 === stage.stageNum;
              return (
                <Grid item xs={3} key={s}>
                  <Box
                    sx={{
                      py: 0.5,
                      px: 0.75,
                      borderRadius: '6px',
                      textAlign: 'center',
                      bgcolor: isCurrent ? '#0F172A' : '#F1F5F9',
                      color: isCurrent ? '#FFFFFF' : '#64748B',
                      fontSize: '0.68rem',
                      fontWeight: isCurrent ? 700 : 500,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={s}
                  >
                    {s}
                  </Box>
                </Grid>
              );
            })}
          </Grid>
        </Box>
      </Box>

      {/* TABS */}
      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{
          borderBottom: '1px solid #E2E8F0',
          px: 2,
          minHeight: 42,
          '& .MuiTab-root': {
            minHeight: 42,
            textTransform: 'none',
            fontWeight: 700,
            fontSize: '0.8rem',
            color: '#475569',
          },
          '& .Mui-selected': { color: '#0F172A' },
        }}
      >
        <Tab label="Overview" />
        <Tab label={`Activity (${totalUpdates})`} />
        <Tab label="Survey" />
        <Tab label="Quotation" />
        <Tab label="Documents" />
      </Tabs>

      {/* BODY */}
      <Box sx={{ flex: 1, overflowY: 'auto', p: 2.5 }}>
        {loadingDetail && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
            <CircularProgress size={22} />
          </Box>
        )}

        {/* TAB 0: OVERVIEW */}
        {tab === 0 && (
          <Stack spacing={2.5}>
            {/* Upcoming */}
            <Box
              sx={{
                p: 2,
                borderRadius: '10px',
                bgcolor: '#FFFBEB',
                border: '1px solid #FDE68A',
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                <Typography sx={{ fontSize: '0.78rem', fontWeight: 800, color: '#92400E', textTransform: 'uppercase' }}>
                  Upcoming
                </Typography>
                {onReschedule && (
                  <Button
                    size="small"
                    startIcon={<RescheduleIcon sx={{ fontSize: 15 }} />}
                    onClick={() => onReschedule(currentLead)}
                    sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.74rem', color: '#92400E' }}
                  >
                    Reschedule
                  </Button>
                )}
              </Stack>

              <Typography sx={{ fontSize: '0.86rem', fontWeight: 700, color: '#0F172A' }}>
                {nextStepTitle || 'No next step scheduled'}
              </Typography>
              {nextStepDate && (
                <Typography sx={{ fontSize: '0.78rem', color: '#475569', mt: 0.25 }}>
                  {formatStepDateTime(nextStepDate)} · {currentLead.assigned_to_name || 'Unassigned'}
                </Typography>
              )}

              {surveyDate && (
                <Box sx={{ mt: 1.25, pt: 1.25, borderTop: '1px dashed #FCD34D' }}>
                  <Typography sx={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
                    Scheduled Site Survey: {formatStepDateTime(surveyDate)}
                  </Typography>
                  {surveyNotes && (
                    <Typography sx={{ fontSize: '0.76rem', color: '#475569', mt: 0.25 }}>
                      {surveyNotes}
                    </Typography>
                  )}
                </Box>
              )}
            </Box>

            {/* Details (2 columns) */}
            <Box>
              <Typography sx={{ fontSize: '0.78rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', mb: 1.25 }}>
                Details
              </Typography>
              <Grid container spacing={1.5}>
                {[
                  ['Phone', currentLead.mobile_number || '—'],
                  ['Location', currentLead.city || currentLead.address || '—'],
                  ['Source', currentLead.lead_source || currentLead.source || '—'],
                  ['Assigned to', currentLead.assigned_to_name || 'Unassigned'],
                  ['Next follow-up', nextStepDate ? formatStepDateTime(nextStepDate) : '—'],
                  ['Added by', currentLead.created_by_name || currentLead.added_by_name || 'System'],
                ].map(([label, val]) => (
                  <Grid item xs={6} key={label}>
                    <Typography sx={{ fontSize: '0.72rem', color: '#64748B' }}>{label}</Typography>
                    <Typography sx={{ fontSize: '0.82rem', fontWeight: 600, color: '#0F172A', mt: 0.2 }}>
                      {val}
                    </Typography>
                  </Grid>
                ))}
              </Grid>
            </Box>

            <Divider />

            {/* Latest activity */}
            <Box>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                <Typography sx={{ fontSize: '0.78rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>
                  Latest activity
                </Typography>
                <Button
                  size="small"
                  onClick={() => setTab(1)}
                  sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.76rem' }}
                >
                  View all {totalUpdates} updates
                </Button>
              </Stack>

              {latestLog ? (
                <Box sx={{ p: 1.5, borderRadius: '8px', bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <Typography sx={{ fontSize: '0.82rem', fontWeight: 600, color: '#0F172A' }}>
                    {latestLog.note || latestLog.title || latestLog.activity_type || 'Update'}
                  </Typography>
                  <Typography sx={{ fontSize: '0.72rem', color: '#64748B', mt: 0.4 }}>
                    {latestLog.actor_name || latestLog.created_by_name || 'System'} · {formatStepDateTime(latestLog.created_at)}
                  </Typography>
                </Box>
              ) : (
                <Typography sx={{ fontSize: '0.8rem', color: '#64748B' }}>
                  No activity recorded yet.
                </Typography>
              )}

              {earlierCount > 0 && (
                <Button
                  size="small"
                  onClick={() => setShowEarlier((prev) => !prev)}
                  sx={{ mt: 1, textTransform: 'none', fontWeight: 700, fontSize: '0.76rem' }}
                >
                  {showEarlier ? 'Hide earlier updates' : `Show ${earlierCount} earlier updates`}
                </Button>
              )}

              {showEarlier && earlierLogs.length > 0 && (
                <Stack spacing={1} sx={{ mt: 1 }}>
                  {earlierLogs.map((item) => (
                    <Box key={item.id} sx={{ p: 1.25, borderRadius: '8px', bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                      <Typography sx={{ fontSize: '0.8rem', color: '#0F172A' }}>
                        {item.note || item.title || item.activity_type}
                      </Typography>
                      <Typography sx={{ fontSize: '0.7rem', color: '#64748B', mt: 0.25 }}>
                        {item.actor_name || item.created_by_name || 'System'} · {formatStepDateTime(item.created_at)}
                      </Typography>
                    </Box>
                  ))}
                </Stack>
              )}
            </Box>

            <Divider />

            {/* Add update */}
            <Box>
              <Typography sx={{ fontSize: '0.78rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', mb: 1 }}>
                Add update
              </Typography>
              <TextField
                fullWidth
                multiline
                minRows={2}
                size="small"
                placeholder="Write a note or call update..."
                value={updateText}
                onChange={(e) => setUpdateText(e.target.value)}
              />
              <Stack direction="row" spacing={1} sx={{ mt: 1.25 }}>
                <Button
                  variant="contained"
                  size="small"
                  disabled={!updateText.trim() || savingUpdate}
                  onClick={handleSaveUpdate}
                  sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#0F172A' }}
                >
                  {savingUpdate ? 'Saving...' : 'Save update'}
                </Button>
                {onReschedule && (
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => onReschedule(currentLead)}
                    sx={{ textTransform: 'none', fontWeight: 700, borderColor: '#CBD5E1', color: '#0F172A' }}
                  >
                    Set next step
                  </Button>
                )}
              </Stack>
            </Box>
          </Stack>
        )}

        {/* TAB 1: ACTIVITY */}
        {tab === 1 && <LeadActivityPanel leadId={currentLead.id} userId={userId} />}

        {/* TAB 2: SURVEY */}
        {tab === 2 && (
          <Stack spacing={2}>
            <Typography sx={{ fontSize: '0.86rem', color: '#475569' }}>
              {surveyDate
                ? `Site survey scheduled for ${formatStepDateTime(surveyDate)}.`
                : 'No site survey scheduled yet.'}
            </Typography>
            {onScheduleSurvey && (
              <Button
                variant="outlined"
                size="small"
                onClick={() => onScheduleSurvey(currentLead)}
                sx={{ alignSelf: 'flex-start', textTransform: 'none', fontWeight: 700 }}
              >
                Schedule / Manage Survey
              </Button>
            )}
          </Stack>
        )}

        {/* TAB 3: QUOTATION */}
        {tab === 3 && (
          <Stack spacing={2}>
            <Typography sx={{ fontSize: '0.86rem', color: '#475569' }}>
              Create or manage solar proposals for {currentLead.customer_name}.
            </Typography>
            <Button
              variant="contained"
              size="small"
              startIcon={<QuoteIcon sx={{ fontSize: 16 }} />}
              onClick={() => onCreateQuotation?.(currentLead)}
              sx={{ alignSelf: 'flex-start', textTransform: 'none', fontWeight: 700, bgcolor: '#0F172A' }}
            >
              Create quotation
            </Button>
          </Stack>
        )}

        {/* TAB 4: DOCUMENTS */}
        {tab === 4 && (
          <Stack spacing={1.5} alignItems="flex-start">
            <DescriptionIcon sx={{ color: '#64748B' }} />
            <Typography sx={{ fontSize: '0.86rem', color: '#475569' }}>
              Lead documents and attachments are managed from the customer/project record or activity log.
            </Typography>
          </Stack>
        )}
      </Box>
    </Drawer>
  );
}
