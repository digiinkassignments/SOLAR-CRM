import React from 'react';
import {
  Avatar,
  Box,
  Button,
  Checkbox,
  Chip,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
} from '@mui/material';
import {
  AssignmentInd as AssignIcon,
  Call as CallIcon,
  Visibility as ViewIcon,
  WarningAmberRounded as WarningIcon,
} from '@mui/icons-material';
import { LEAD_STATUSES } from '../../utils/leadStages';

const STAGE_ORDER = [
  'New',
  'Contacted',
  'Qualified',
  'Survey Scheduled',
  'Survey Done',
  'Quotation',
  'Negotiation',
  'Won',
];

export function getStageInfo(status) {
  const normalized = String(status || 'New').trim();
  const idx = STAGE_ORDER.findIndex((s) => s.toLowerCase() === normalized.toLowerCase());
  const stageNum = idx >= 0 ? idx + 1 : 1;
  const meta = LEAD_STATUSES[normalized] || LEAD_STATUSES[STAGE_ORDER[stageNum - 1]] || {
    color: '#2563EB',
    bg: '#EFF6FF',
    border: '#BFDBFE',
  };
  return { label: normalized, stageNum, totalStages: 8, meta };
}

export function formatStepDateTime(dt) {
  if (!dt) return '';
  const d = new Date(dt);
  if (Number.isNaN(d.getTime())) return String(dt);
  const datePart = d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).toLowerCase();
  return `${datePart}, ${timePart}`;
}

export function getInitials(name) {
  const parts = String(name || 'L').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

export function hasNoContact2Days(lead) {
  if (lead?.no_contact_2_days || lead?.no_contact_alert) return true;
  if (lead?.days_since_contact != null && Number(lead.days_since_contact) >= 2) return true;
  const refDate = lead?.last_contacted_at || lead?.updated_at || lead?.created_at;
  if (!refDate) return false;
  const diffMs = Date.now() - new Date(refDate).getTime();
  return diffMs >= 48 * 60 * 60 * 1000 && String(lead?.status || '').toLowerCase() === 'new';
}

export default function AllLeadsTable({
  leads = [],
  selectedIds = [],
  onToggleSelect,
  onToggleSelectAll,
  onOpenDrawer,
  onCall,
  onAssign,
}) {
  const isStacked = useMediaQuery('(max-width:1100px)');
  const allSelected = leads.length > 0 && leads.every((l) => selectedIds.includes(l.id));
  const someSelected = leads.some((l) => selectedIds.includes(l.id)) && !allSelected;

  return (
    <Box>
      <TableContainer
        component={Paper}
        elevation={0}
        sx={{
          bgcolor: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: '12px',
          overflowX: 'auto',
        }}
      >
        <Table aria-label="All Leads Table" sx={{ minWidth: isStacked ? '100%' : 920 }}>
          {!isStacked && (
            <TableHead>
              <TableRow sx={{ bgcolor: '#F8FAFC', '& th': { borderBottom: '1px solid #E2E8F0', py: 1.25 } }}>
                <TableCell padding="checkbox" sx={{ width: 48 }}>
                  <Checkbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onChange={(e) => onToggleSelectAll?.(e.target.checked)}
                    inputProps={{ 'aria-label': 'Select all leads on page' }}
                    size="small"
                  />
                </TableCell>
                <TableCell sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Lead
                </TableCell>
                <TableCell sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Stage
                </TableCell>
                <TableCell sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Next step
                </TableCell>
                <TableCell sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Owner
                </TableCell>
                <TableCell align="right" sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Actions
                </TableCell>
              </TableRow>
            </TableHead>
          )}

          <TableBody>
            {leads.map((lead) => {
              const isSelected = selectedIds.includes(lead.id);
              const stage = getStageInfo(lead.status);
              const isUnassigned = !lead.assigned_to && !lead.assigned_to_name;
              const noContactAlert = hasNoContact2Days(lead);
              const leadCode = lead.lead_code || `LD${String(lead.id).padStart(6, '0')}`;
              const systemType = lead.property_type || lead.system_type || lead.lead_type || 'Residential';
              const capacityText = lead.system_capacity_kw ? `${Number(lead.system_capacity_kw).toFixed(2)} kW` : null;
              const subLine = [leadCode, systemType, capacityText].filter(Boolean).join(' · ');

              const nextStepTitle = lead.next_step_title || lead.primary_action?.label || (lead.next_followup_date ? 'Follow-up' : '');
              const nextStepDate = lead.next_step_date || lead.next_followup_date || lead.followup_date;

              return (
                <TableRow
                  key={lead.id}
                  hover
                  onClick={() => onOpenDrawer?.(lead)}
                  sx={{
                    cursor: 'pointer',
                    height: isStacked ? 'auto' : 80,
                    bgcolor: isSelected ? '#F0F9FF' : '#FFFFFF',
                    '&:hover': { bgcolor: isSelected ? '#E0F2FE' : '#F8FAFC' },
                    '& td': { borderBottom: '1px solid #E2E8F0', py: 1.5 },
                    ...(isStacked && {
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'stretch',
                      p: 1.5,
                      borderBottom: '1px solid #E2E8F0',
                      '& td': { borderBottom: 'none', p: 0.5 },
                    }),
                  }}
                >
                  {/* 1. Checkbox */}
                  <TableCell
                    padding="checkbox"
                    onClick={(e) => e.stopPropagation()}
                    sx={{ width: isStacked ? 'auto' : 48 }}
                  >
                    <Checkbox
                      checked={isSelected}
                      onChange={() => onToggleSelect?.(lead.id)}
                      inputProps={{ 'aria-label': `Select ${lead.customer_name || leadCode}` }}
                      size="small"
                    />
                  </TableCell>

                  {/* 2. Lead */}
                  <TableCell>
                    <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#0F172A', lineHeight: 1.3 }}>
                      {lead.customer_name || 'Unnamed Lead'}
                    </Typography>
                    <Typography sx={{ fontSize: '0.76rem', color: '#475569', mt: 0.25 }}>
                      {subLine}
                    </Typography>
                  </TableCell>

                  {/* 3. Stage */}
                  <TableCell>
                    <Chip
                      label={stage.label}
                      size="small"
                      sx={{
                        height: 24,
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        bgcolor: stage.meta.bg || '#EFF6FF',
                        color: stage.meta.color || '#1D4ED8',
                        border: `1px solid ${stage.meta.border || '#BFDBFE'}`,
                      }}
                    />
                    <Typography sx={{ fontSize: '0.72rem', color: '#64748B', mt: 0.4 }}>
                      Stage {stage.stageNum} of {stage.totalStages}
                    </Typography>
                  </TableCell>

                  {/* 4. Next step */}
                  <TableCell>
                    {nextStepTitle ? (
                      <>
                        <Typography sx={{ fontWeight: 700, fontSize: '0.82rem', color: '#0F172A' }}>
                          {nextStepTitle}
                        </Typography>
                        {nextStepDate && (
                          <Typography sx={{ fontSize: '0.74rem', color: '#475569', mt: 0.2 }}>
                            {formatStepDateTime(nextStepDate)}
                          </Typography>
                        )}
                      </>
                    ) : (
                      <Typography sx={{ fontSize: '0.78rem', color: '#64748B' }}>
                        No next step
                      </Typography>
                    )}
                    {noContactAlert && (
                      <Chip
                        icon={<WarningIcon sx={{ fontSize: '14px !important', color: '#B91C1C !important' }} />}
                        label="No contact for 2 days"
                        size="small"
                        sx={{
                          mt: 0.5,
                          height: 22,
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          bgcolor: '#FEF2F2',
                          color: '#B91C1C',
                          border: '1px solid #FECACA',
                        }}
                      />
                    )}
                  </TableCell>

                  {/* 5. Owner */}
                  <TableCell>
                    {isUnassigned ? (
                      <Chip
                        label="Unassigned"
                        size="small"
                        sx={{
                          height: 24,
                          fontSize: '0.73rem',
                          fontWeight: 700,
                          bgcolor: '#FEF2F2',
                          color: '#B91C1C',
                          border: '1px solid #FECACA',
                        }}
                      />
                    ) : (
                      <Stack direction="row" alignItems="center" spacing={1}>
                        <Avatar
                          sx={{
                            width: 26,
                            height: 26,
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            bgcolor: '#E2E8F0',
                            color: '#1E293B',
                          }}
                        >
                          {getInitials(lead.assigned_to_name)}
                        </Avatar>
                        <Typography sx={{ fontSize: '0.82rem', fontWeight: 600, color: '#1E293B' }}>
                          {lead.assigned_to_name}
                        </Typography>
                      </Stack>
                    )}
                  </TableCell>

                  {/* 6. Actions */}
                  <TableCell align={isStacked ? 'left' : 'right'} onClick={(e) => e.stopPropagation()}>
                    <Stack direction="row" spacing={1} justifyContent={isStacked ? 'flex-start' : 'flex-end'}>
                      {isUnassigned ? (
                        <Button
                          variant="contained"
                          size="small"
                          startIcon={<AssignIcon sx={{ fontSize: 16 }} />}
                          onClick={(e) => {
                            e.stopPropagation();
                            onAssign?.(lead);
                          }}
                          sx={{
                            minHeight: 36,
                            textTransform: 'none',
                            fontWeight: 700,
                            fontSize: '0.76rem',
                            bgcolor: '#D97706',
                            color: '#FFFFFF',
                            '&:hover': { bgcolor: '#B45309' },
                          }}
                        >
                          Assign
                        </Button>
                      ) : (
                        <Button
                          variant="contained"
                          size="small"
                          startIcon={<CallIcon sx={{ fontSize: 16 }} />}
                          onClick={(e) => {
                            e.stopPropagation();
                            onCall?.(lead.mobile_number);
                          }}
                          sx={{
                            minHeight: 36,
                            textTransform: 'none',
                            fontWeight: 700,
                            fontSize: '0.76rem',
                            bgcolor: '#0F172A',
                            color: '#FFFFFF',
                            '&:hover': { bgcolor: '#1E293B' },
                          }}
                        >
                          Call now
                        </Button>
                      )}
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<ViewIcon sx={{ fontSize: 16 }} />}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDrawer?.(lead);
                        }}
                        sx={{
                          minHeight: 36,
                          textTransform: 'none',
                          fontWeight: 700,
                          fontSize: '0.76rem',
                          borderColor: '#CBD5E1',
                          color: '#0F172A',
                          '&:hover': { borderColor: '#94A3B8', bgcolor: '#F8FAFC' },
                        }}
                      >
                        View
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      <Typography sx={{ fontSize: '0.78rem', color: '#475569', mt: 1.25, px: 0.5 }}>
        Showing {leads.length} {leads.length === 1 ? 'lead' : 'leads'}
      </Typography>
    </Box>
  );
}
