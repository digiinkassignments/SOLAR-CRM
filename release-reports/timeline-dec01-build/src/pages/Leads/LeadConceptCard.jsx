import { LeadAlerts, leadDate } from './LeadSummaryViews';
import { leadCardPalette } from './leadCardPalette';
import { Box, Button, Checkbox, Chip, IconButton, Paper, Stack, Typography } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import LeadIcon from './LeadIcon';

const stages = ['New', 'Contacted', 'Qualified', 'Survey Scheduled', 'Survey Done', 'Quotation', 'Negotiation', 'Won'];
const positions = { 'New Lead': 0, Contacted: 1, Qualified: 2, 'Site Survey Scheduled': 3, 'Site Visit Scheduled': 3, 'Site Survey Done': 4, 'Survey Completed': 4, 'Quotation Sent': 5, Negotiation: 6, Won: 7 };
const shortDate = value => value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '';
function Field({ label, children }) { return <Box sx={{ minWidth: 0 }}><Typography sx={{ display: 'flex', alignItems: 'center', gap: .6, fontSize: 11, fontWeight: 700, color: '#596170', letterSpacing: '.04em', textTransform: 'uppercase' }}><LeadIcon name={label} size={15} />{label}</Typography><Typography sx={{ fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>{children || 'Not recorded'}</Typography></Box>; }

export default function LeadConceptCard({ lead, selected, selectable, onSelect, onCall, onWhatsApp, onQuote, onMenu, onActivity, onPrimary, onCustomer, onProject, hideActions = false }) {
  const index = lead.pipeline_index ?? positions[lead.status];
  const palette = leadCardPalette(lead.status);
  const survey = lead.next_survey;
  const followup = lead.effective_next_follow_up_date || lead.next_follow_up_date;
  const latest = lead.latest_activity;
  const nextStep = lead.next_step;
  const dateTime = value => {
    if (!value) return 'No next step set';
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return shortDate(value);
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  return <Paper variant="outlined" sx={{ mb: 2.5, borderRadius: 3, overflow: 'hidden', borderColor: selected ? '#4f46e5' : palette.border, borderTop: `4px solid ${palette.accent}`, color: '#17202f', boxShadow: '0 3px 12px rgba(15,23,42,.04)', '&:hover': { boxShadow: '0 6px 22px rgba(15,23,42,.08)' } }}>
    <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2} sx={{ p: { xs: 2, md: 2.5 }, bgcolor: palette.tint, borderBottom: `1px solid ${palette.border}` }}>
      <Stack direction="row" alignItems="center" spacing={1} useFlexGap sx={{ minWidth: 0, flexWrap: 'wrap', width: { xs: '100%', md: 'auto' } }}>
        {selectable && <Checkbox checked={selected} onChange={onSelect} size="small" slotProps={{ input: { 'aria-label': `Select ${lead.customer_name}` } }} />}
        <Typography sx={{ display: 'flex', alignItems: 'center', gap: .7, fontSize: 19, fontWeight: 800, overflowWrap: 'anywhere', flexBasis: { xs: '100%', sm: 'auto' }, flexShrink: 0, maxWidth: '100%' }}><LeadIcon name="name" size={21} />{lead.customer_name || 'Untitled lead'}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'inline-flex', alignItems: 'center', gap: .4 }}><LeadIcon name="id" size={14} />{lead.lead_code || `LE${lead.id}`}</Typography>
        <Chip size="small" icon={<LeadIcon name={lead.status || 'New Lead'} />} label={lead.status || 'New Lead'} sx={{ bgcolor: palette.badge, color: palette.text, fontWeight: 800, height: 32, border: `1px solid ${palette.border}`, '& .MuiChip-icon': { color: 'inherit' } }} />
        <LeadAlerts lead={lead} />
        <Chip size="small" icon={<LeadIcon name="requirement" />} label={`${lead.solar_requirement || 'Residential'}${lead.required_kw ? ` ${lead.required_kw} kW` : ''}`} />
      </Stack>
      {!hideActions && <Stack direction="row" spacing={1} sx={{ flexShrink: 0, flexWrap: 'wrap', gap: .5, '& .MuiButton-root': { textTransform: 'none', borderRadius: 2, fontWeight: 700, minHeight: 44 } }}>
        <Button startIcon={<LeadIcon name="call" />} variant="outlined" color="inherit" onClick={onCall} disabled={!lead.mobile_number}>Call</Button>
        <Button startIcon={<LeadIcon name="whatsapp" />} variant="outlined" sx={{ color: '#166534', bgcolor: '#f0fdf4', borderColor: '#86efac' }} onClick={onWhatsApp} disabled={!lead.mobile_number}>WhatsApp</Button>
        <Button startIcon={<LeadIcon name={lead.primary_action?.type || 'quotation'} />} variant="contained" onClick={onPrimary || onQuote} disabled={lead.primary_action?.type === 'call' && !lead.mobile_number} sx={{ bgcolor: '#111827' }}>{lead.primary_action?.type === 'project' && !onProject ? 'View activity' : lead.primary_action?.label || 'Quote'}</Button>
        <IconButton sx={{ width: 44, height: 44 }} onClick={onMenu} aria-label={`Actions for ${lead.customer_name}`}><MoreVertIcon /></IconButton>
      </Stack>}
    </Stack>
    <Box sx={{ display: { xs: 'none', sm: 'block' }, px: { xs: 2, md: 2.5 }, pt: 2, overflowX: 'auto' }}>
      <Box role="list" aria-label="Lead pipeline" sx={{ display: 'grid', gridTemplateColumns: 'repeat(8,minmax(88px,1fr))', gap: .75, minWidth: 740 }}>
        {stages.map((stage, i) => <Box key={stage} role="listitem" aria-current={index === i ? 'step' : undefined} sx={{ borderTop: '4px solid', borderColor: index === i ? '#5546e8' : index > i ? '#20a15b' : '#e5e7eb', pt: 1, pb: 2 }}><Typography sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: .4, textAlign: 'center', fontSize: 11, fontWeight: 700, color: index === i ? '#443795' : index > i ? '#267049' : '#616977' }}><LeadIcon name={stage} size={14} />{stage}</Typography></Box>)}
      </Box>
    </Box>
    <Box sx={{ display: { xs: 'block', sm: 'none' }, mx: 2, my: 2, p: 1.5, bgcolor: '#eef2ff', borderRadius: 2 }}>
      <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#3730a3' }}><LeadIcon name={stages[index] || lead.status} sx={{ mr: .6 }} />{index == null ? `${lead.status} - previous stage not recorded` : `${stages[index]} - Step ${index + 1} of 8`}</Typography>
    </Box>
    <Box sx={{ mx: { xs: 2, md: 2.5 }, p: 2, bgcolor: palette.tint, border: `1px solid ${palette.border}`, borderLeft: `4px solid ${palette.accent}`, borderRadius: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '1fr 1.4fr 1.2fr 1.5fr 2.5fr' }, gap: 2 }}>
      <Box><Field label="Next step">{nextStep?.label || 'No next step set'}</Field>{nextStep?.tone === 'warning' && !nextStep.at && <Typography variant="caption" sx={{ color: '#92400e' }}>No next step set</Typography>}</Box>
      {nextStep?.at && <Field label="When">{dateTime(nextStep.at)}</Field>}
      {(nextStep?.fields || []).map(field => <Field key={field.label} label={field.label}>{['Scheduled on','Sent on','Valid until','Closed on','Revisit date'].includes(field.label) && field.value !== 'Not recorded' ? dateTime(field.value) : field.value}</Field>)}
      {!hideActions && lead.status === 'Won' && onCustomer && lead.customer_id && <Button onClick={onCustomer}>Open customer</Button>}
      {!hideActions && lead.status === 'Won' && onProject && lead.linked_project && <Button onClick={onProject}>Open project</Button>}
    </Box>
    <Box sx={{ p: { xs: 2, md: 2.5 }, display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5,minmax(0,1fr))' }, gap: 2 }}>
      <Field label="Phone">{lead.mobile_number}</Field><Field label="Location">{[lead.city, lead.state].filter(Boolean).join(', ')}</Field><Field label="Source">{lead.lead_source}</Field>
      <Box><Field label="Assigned to">{lead.assigned_to_name || 'Unassigned'}</Field><Typography variant="caption" color="text.secondary"><LeadIcon name="added by" size={13} sx={{ mr: .4 }} />Added by: {lead.created_by_name || 'Not recorded'}</Typography></Box>
      <Field label="Next follow-up">{leadDate(lead.next_follow_up_at)}</Field>
    </Box>
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={2} sx={{ px: 2.5, py: 1.75, bgcolor: palette.tint, borderTop: `1px solid ${palette.border}` }}>
      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}><LeadIcon name="latest" sx={{ mr: .6 }} /><strong>Latest:</strong> {latest ? `${latest.remark || latest.action_type} - ${latest.actor_name} - ${leadDate(latest.created_at)}` : 'No activity recorded'}</Typography>
      {!hideActions && <Button startIcon={<LeadIcon name="activity" />} variant="outlined" color="inherit" onClick={onActivity} sx={{ flexShrink: 0, textTransform: 'none', fontWeight: 700, borderRadius: 2 }}>View activity ({lead.activity_count || 0} updates)</Button>}
    </Stack>
  </Paper>;
}
