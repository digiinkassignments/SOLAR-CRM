import LeadInlineRemark from './LeadInlineRemark';
import { Box, Button, Checkbox, Chip, IconButton, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import { leadCardPalette } from './leadCardPalette';
import LeadIcon from './LeadIcon';

export function leadDate(value) {
  if (!value) return 'Not scheduled';
  const text = String(value);
  const local = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(text) && !/(Z|[+-]\d{2}:?\d{2})$/.test(text) ? text.replace(' ', 'T') + '+05:30' : value;
  const parsed = new Date(local);
  if (Number.isNaN(parsed.getTime())) return 'Not recorded';
  return parsed.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
    ...(/^\d{4}-\d{2}-\d{2}$/.test(text) ? {} : { hour: '2-digit', minute: '2-digit' }),
  });
}
export function LeadAlerts({ lead }) {
  return <Stack direction="row" useFlexGap flexWrap="wrap" spacing={0.75} aria-label="Lead alerts">
    {(lead.alert_flags || []).slice(0, 3).map(alert => <Chip key={alert.code} size="small" icon={<LeadIcon name={alert.label || alert.code} />} label={alert.label}
      sx={{ fontWeight: 700, bgcolor: alert.severity === 'error' ? '#fee2e2' : '#fef3c7', color: alert.severity === 'error' ? '#991b1b' : '#92400e', '& .MuiChip-icon': { color: 'inherit' } }} />)}
  </Stack>;
}
function Status({ lead }) {
  const colors = leadCardPalette(lead.status);
  return <Chip size="small" icon={<LeadIcon name={lead.status} />} label={lead.status} sx={{ bgcolor: colors.badge, color: colors.text, fontWeight: 700, '& .MuiChip-icon': { color: 'inherit' } }} />;
}
function NextStep({ lead }) {
  return <Box><Typography variant="body2" fontWeight={700}>{lead.next_step?.label || 'No next step set'}</Typography>
    <Typography variant="caption" color={lead.next_step_at ? 'text.secondary' : 'warning.dark'}>{lead.next_step_at ? leadDate(lead.next_step_at) : 'No next step set'}</Typography></Box>;
}
export default function LeadSummaryViews({ mode, leads, selectedIds, selectable, onSelect, onMenu, onActivity, onEdit, onView, onFollowup, hideActions = false }) {
  const actions = lead => hideActions ? null : <Stack direction="row" alignItems="center"><Button size="small" variant="outlined" onClick={() => onView?.(lead)}>View</Button><Button size="small" onClick={() => onActivity(lead)}>History</Button>{onFollowup&&!['Won','Lost','Invalid'].includes(lead.status)&&<Button size="small" onClick={()=>onFollowup(lead)}>Add follow-up</Button>}
    <IconButton aria-label={`Actions for ${lead.customer_name}`} onClick={event => onMenu(event, lead)} sx={{ width: 44, height: 44 }}><MoreVertIcon /></IconButton></Stack>;
  if (mode === 'table') return <TableContainer component={Paper} variant="outlined"><Table sx={{ minWidth: 1000 }} aria-label="Leads">
    <TableHead><TableRow>{['Lead / Contact', 'Status', 'Next step (IST)', 'Assigned to', 'Alerts', 'Latest remark', 'Follow-up (IST)', 'Actions'].map(title => <TableCell key={title}>{title}</TableCell>)}</TableRow></TableHead>
    <TableBody>{leads.map(lead => <TableRow key={lead.id} selected={selectedIds.includes(lead.id)}>
      <TableCell><Stack direction="row" alignItems="center">{selectable && <Checkbox checked={selectedIds.includes(lead.id)} onChange={() => onSelect(lead.id)} slotProps={{ input: { 'aria-label': `Select ${lead.customer_name}` } }} />}
        <Box><Button onClick={()=>onEdit?.(lead)} sx={{p:0,color:"#111827",fontWeight:700,textAlign:"left"}}>{lead.customer_name}</Button><Typography variant="caption">{lead.lead_code}</Typography><Typography sx={{fontSize:12,mt:.5}}>{lead.mobile_number}<br/>{lead.email}</Typography><Typography sx={{fontSize:11,color:"#64748B",mt:.5}}>Created by {lead.created_by_name||"System"}<br/>Updated by {lead.updated_by_name||"System"}</Typography></Box></Stack></TableCell>
      <TableCell><Status lead={lead} /></TableCell><TableCell><NextStep lead={lead} /></TableCell>
      <TableCell>{lead.assigned_to_name || 'Unassigned'}</TableCell><TableCell><LeadAlerts lead={lead} /></TableCell>
      <TableCell sx={{ maxWidth: 300, overflowWrap: 'anywhere' }}>{lead.latest_remark?.text || lead.initial_remark || 'No remarks added yet.'}<Typography sx={{fontSize:11,color:'#64748B',mt:.5}}>{lead.latest_remark?.actor_name || lead.created_by_name || 'System'} - {leadDate(lead.latest_remark?.created_at || lead.created_at)}</Typography>{!hideActions&&<LeadInlineRemark leadId={lead.id}/>}</TableCell>
      <TableCell sx={{ color: lead.alert_codes?.includes('followup_overdue') ? 'error.dark' : 'inherit' }}>{leadDate(lead.next_follow_up_at)}</TableCell><TableCell>{actions(lead)}</TableCell>
    </TableRow>)}</TableBody></Table></TableContainer>;
  return <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2,minmax(0,1fr))', xl: 'repeat(3,minmax(0,1fr))' }, gap: 2 }}>
    {leads.map(lead => <Paper key={lead.id} variant="outlined" sx={{ p: 2, borderRadius: 3, minWidth: 0 }}>
      <Stack direction="row" alignItems="center" spacing={1}>{selectable && <Checkbox checked={selectedIds.includes(lead.id)} onChange={() => onSelect(lead.id)} slotProps={{ input: { 'aria-label': `Select ${lead.customer_name}` } }} />}
        <Box sx={{ flex: 1, minWidth: 0 }}><Typography fontWeight={800} sx={{ overflowWrap: 'anywhere' }}>{lead.customer_name}</Typography><Typography variant="caption">{lead.lead_code}</Typography><Typography sx={{fontSize:12,mt:.5}}>{lead.mobile_number}<br/>{lead.email}</Typography><Typography sx={{fontSize:11,color:"#64748B",mt:.5}}>Created by {lead.created_by_name||"System"}<br/>Updated by {lead.updated_by_name||"System"}</Typography></Box><Status lead={lead} /></Stack>
      <Box sx={{ my: 2 }}><NextStep lead={lead} /></Box><LeadAlerts lead={lead} />
      <Typography variant="body2" sx={{ mt: 2 }}>Owner: {lead.assigned_to_name || 'Unassigned'}</Typography>{actions(lead)}
    </Paper>)}
  </Box>;
}
