import SurveyIcon from '@mui/icons-material/EventAvailable';
import CallIcon from '@mui/icons-material/PhoneInTalk';
import StatusIcon from '@mui/icons-material/SwapHoriz';
import QuoteIcon from '@mui/icons-material/Description';
import AssignIcon from '@mui/icons-material/PersonAddAlt1';
import ProfileIcon from '@mui/icons-material/AccountCircle';
import HistoryIcon from '@mui/icons-material/History';
import AIIcon from '@mui/icons-material/AutoAwesome';
import EditIcon from '@mui/icons-material/EditOutlined';
import HoldIcon from '@mui/icons-material/PauseCircleOutlined';
import DeleteIcon from '@mui/icons-material/Delete';
import { Children, Fragment, cloneElement, isValidElement, useState } from 'react';
const flattenItems = (children, prefix = '') => Children.toArray(children).flatMap((child, index) => isValidElement(child) && child.type === Fragment ? flattenItems(child.props.children, `${prefix}${index}.`) : [isValidElement(child) ? cloneElement(child, { key: `${prefix}${index}` }) : child]);
import { Menu, MenuItem, MenuList, ListSubheader, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Button, Stack, Alert, Checkbox, FormControlLabel, Drawer, Typography, Tooltip, useMediaQuery } from '@mui/material';
import api from '../../api/axios';

export default function LeadActionsMenu({ anchorEl, lead, onClose, onSurvey, onCall, onCallLog, onFollowup, onQuote, onRevise, onAssign, onProfile, onActivity, onAI, onEdit, onArchive, onCustomer, onProject, canAssign, canSurvey, statuses, onUpdated }) {
  const [surveyReport, setSurveyReport] = useState(null);
  const [reportError, setReportError] = useState('');
  async function openSurveyReport() {
    const id = lead.id; onClose(); setSurveyReport({ loading: true }); setReportError('');
    try { const response = await api.get(`/surveys/lead/${id}`); setSurveyReport(response.data.data || {}); }
    catch { setSurveyReport({}); setReportError('Could not load the survey report. Please close and try again.'); }
  }
  const mobile = useMediaQuery('(max-width:600px)');
  const [noteTarget,setNoteTarget]=useState(null),[manualNote,setManualNote]=useState('');
  const [target, setTarget] = useState(null);
  const [mode, setMode] = useState('status');
  const [choices, setChoices] = useState(statuses);
  const [status, setStatus] = useState('');
  const [reasonChoice,setReasonChoice]=useState('');
  const [reason, setReason] = useState('');
  const [revisitDate, setRevisitDate] = useState('');
  const [revisitTime, setRevisitTime] = useState('09:00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const closed = ['On Hold', 'Lost', 'Invalid'].includes(lead?.status);
  const won = lead?.status === 'Won';
  const booked = lead?.next_survey?.status === 'scheduled';
  const quoteReason = booked ? 'Complete or cancel the booked survey first.' : !['Qualified', 'Site Survey Done', 'Quotation Sent', 'Negotiation'].includes(lead?.status) ? 'Qualify the lead before generating a quotation.' : '';
  const run = action => { const row = lead; onClose(); action?.(row); };
  function openChange(kind = 'status') {
    const row = lead;
    onClose(); setTarget(row); setMode(kind); setReason('');setReasonChoice(''); setError(''); setConflict(null); setConfirmed(false); setRevisitDate(''); setRevisitTime('09:00');
    const options = kind === 'inactive' ? ['On Hold'] : kind === 'close' ? ['On Hold', 'Lost', 'Invalid'] : kind === 'reopen' ? ['New Lead', 'Contacted', 'Qualified', 'Site Survey Done', 'Negotiation'] : statuses;
    setChoices(options);
    setStatus(kind === 'inactive' ? 'On Hold' : kind === 'close' ? 'On Hold' : kind === 'reopen' ? (options.includes(row.pipeline_status) ? row.pipeline_status : 'Qualified') : kind === 'won' ? 'Won' : row.status);
  }
  const heading = text => <ListSubheader sx={{ bgcolor: '#f8fafc', lineHeight: '30px', fontSize: 11, textTransform: 'uppercase', fontWeight: 700 }}>{text}</ListSubheader>;
  function item(label, Icon, color, action, disabledReason = '') {
    const entry = <MenuItem disabled={Boolean(disabledReason)} onClick={action} sx={{ minHeight: 44, py: 1.3, fontSize: 14, whiteSpace: 'normal', alignItems: 'flex-start' }}>
      <Icon aria-hidden="true" sx={{ fontSize: 18, mr: 1.25, mt: .25, flexShrink: 0, color }} />
      <span>{label}{disabledReason && <Typography component="span" sx={{ display: 'block', mt: .25 }} variant="caption">{disabledReason}</Typography>}</span>
    </MenuItem>;
    return disabledReason ? <Tooltip key={label} title={disabledReason}><span>{entry}</span></Tooltip> : entry;
  }
  const content = <>
    {heading('Next step')}
    {won ? <>{item('Open customer', ProfileIcon, '#2563eb', () => run(onCustomer), !onCustomer || !lead?.customer_id ? 'Open through your authorised customer workspace.' : '')}
      {item('Open project', SurveyIcon, '#4338ca', () => run(onProject), !onProject || !lead?.linked_project ? 'No accessible linked project.' : '')}</>
      : closed ? item('Reopen lead', StatusIcon, '#6d28d9', () => openChange('reopen'))
      : booked && !['Quotation Sent', 'Negotiation'].includes(lead?.status) ? <>{item('Reschedule survey', SurveyIcon, '#4338ca', () => run(onSurvey), canSurvey ? '' : 'Your plan does not include survey scheduling.')}
        {item('Cancel survey', SurveyIcon, '#b91c1c', () => openChange('cancel'))}</>
      : lead?.status === 'New Lead' ? item('Call now', CallIcon, '#0f766e', () => run(onCall || onCallLog), lead?.mobile_number ? '' : 'Phone number is not recorded.')
      : lead?.status === 'Site Survey Done' ? item('Generate quotation', QuoteIcon, '#b45309', () => run(onQuote))
      : ['Quotation Sent', 'Negotiation'].includes(lead?.status) ? item('Log follow-up', CallIcon, '#0f766e', () => run(onCallLog))
      : item('Schedule site survey', SurveyIcon, '#4338ca', () => run(onSurvey), canSurvey ? '' : 'Your plan does not include survey scheduling.')}
    {!closed && (won || ['Quotation Sent', 'Negotiation'].includes(lead?.status)) && <>
      {heading('Site survey')}
      {booked ? <>{item('Reschedule survey', SurveyIcon, '#4338ca', () => run(onSurvey), canSurvey ? '' : 'Your plan does not include survey scheduling.')}
        {item('Cancel survey', SurveyIcon, '#b91c1c', () => openChange('cancel'))}</>
        : lead?.latest_survey?.status === 'completed' ? item('View completed survey and report', SurveyIcon, '#15803d', openSurveyReport)
        : item('Schedule site survey', SurveyIcon, '#4338ca', () => run(onSurvey), canSurvey ? '' : 'Your plan does not include survey scheduling.')}
    </>}
    {!won && !closed && <>{heading('Work on this lead')}
      {item('Log call or follow-up', CallIcon, '#0f766e', () => run(onCallLog))}
      {item('Change status', StatusIcon, '#6d28d9', () => openChange())}
      {lead?.status !== 'Site Survey Done' && item('Generate quotation', QuoteIcon, '#b45309', () => run(onQuote), quoteReason)}
      {['Quotation Sent', 'Negotiation'].includes(lead?.status) && <>
        {item('Revise quotation', QuoteIcon, '#b45309', () => run(onRevise), !lead?.linked_quotation ? 'No linked quotation to revise.' : '')}
        {item('Mark as won', StatusIcon, '#15803d', () => openChange('won'), !lead?.customer_id || !lead?.linked_project ? 'Confirm and link the customer and project first.' : '')}
      </>}
    </>}
    {canAssign && item('Assign or reassign', AssignIcon, '#15803d', () => run(onAssign))}
    {!won && !closed && item('Mark as inactive', HoldIcon, '#b45309', () => openChange('inactive'), booked ? 'Cancel the scheduled survey first.' : '')}
    {onFollowup && item('Add follow-up', CallIcon, '#0f766e', () => run(onFollowup), ['Won','Lost','Invalid'].includes(lead?.status) ? 'This lead is closed. Reopen it before scheduling a follow-up.' : '')}
    {heading('View')}
    {item('Lead profile', ProfileIcon, '#2563eb', () => run(onProfile))}
    {item('History', HistoryIcon, '#0e7490', () => run(onActivity))}
    {item('AI copilot and call script', AIIcon, '#7c3aed', () => run(onAI))}
    {heading('More')}
    {item('Add note', EditIcon, '#b45309', () => {setNoteTarget(lead);setManualNote('');setError('');onClose();})}
    {item('Edit lead details', EditIcon, '#b45309', () => run(onEdit))}
    {!won && !closed && item('Mark as on hold or lost', HoldIcon, '#c2410c', () => openChange('close'), booked ? 'Cancel the scheduled survey first.' : '')}
    {canAssign && item('Delete lead', DeleteIcon, '#b91c1c', () => run(onArchive))}
  </>;
  const entries = flattenItems(content);
  async function save() {
    setSaving(true); setError('');
    try {
      const payload = { status, remark: [reasonChoice,reason.trim()].filter(Boolean).join(': '), revisit_date: revisitDate, revisit_time: revisitTime, confirm_contradiction: confirmed, conflict_activity_id: conflict?.activityId };
      if (mode === 'cancel') await api.post(`/leads/${target.id}/cancel-survey`, { survey_id: target.next_survey.id, reason: reason.trim() });
      else await api.patch(`/leads/${target.id}/status`, payload);
      setTarget(null); onUpdated();
    } catch (e) {
      const data = e.response?.data;
      if (data?.code === 'STATUS_CONTRADICTION') { setConflict({ activityId: data.conflict_activity_id, message: data.message }); setConfirmed(false); }
      else setError(data?.message || 'Could not save this action.');
    } finally { setSaving(false); }
  }
  return <>
    <Dialog open={Boolean(surveyReport)} onClose={() => setSurveyReport(null)} fullWidth maxWidth="sm"><DialogTitle>Completed site survey</DialogTitle><DialogContent>
      {reportError && <Alert severity="error">{reportError}</Alert>}
      {surveyReport?.loading ? <Typography>Loading survey report?</Typography> : <Stack spacing={1.5}>
        {[['Result', 'feasibility_verdict'], ['Engineer', 'engineer_name'], ['Recommended capacity (kW)', 'proposed_capacity_kw'], ['Site address', 'site_address'], ['Roof type', 'roof_type'], ['Roof area (sqft)', 'roof_area_sqft'], ['Electrical phase', 'electrical_phase'], ['Feasibility notes', 'feasibility_notes'], ['Not feasible reason', 'not_feasible_reason'], ['Site notes', 'site_notes'], ['Project', 'project_number']].map(([label, key]) => <Typography key={key} sx={{ overflowWrap: 'anywhere' }}><strong>{label}:</strong> {surveyReport?.[key] ?? 'Not recorded'}</Typography>)}
      </Stack>}
    </DialogContent><DialogActions><Button variant="outlined" onClick={() => setSurveyReport(null)}>Close</Button></DialogActions></Dialog>
    <Dialog open={Boolean(noteTarget)} onClose={()=>!saving&&setNoteTarget(null)} fullWidth maxWidth="sm"><DialogTitle>Add note</DialogTitle><DialogContent>{error&&<Alert severity="error">{error}</Alert>}<TextField fullWidth multiline minRows={3} label="Note" sx={{mt:1}} value={manualNote} onChange={e=>setManualNote(e.target.value)} inputProps={{maxLength:2000}}/></DialogContent><DialogActions><Button disabled={saving} onClick={()=>setNoteTarget(null)}>Cancel</Button><Button variant="contained" disabled={saving||!manualNote.trim()} onClick={async()=>{setSaving(true);try{await api.post(`/leads/${noteTarget.id}/followups`,{note:manualNote,followup_type:'Note'});window.dispatchEvent(new CustomEvent('lead-activity-updated',{detail:{leadId:noteTarget.id}}));setNoteTarget(null);onUpdated?.();}catch(e){setError(e.response?.data?.message||'Could not add note.');}finally{setSaving(false);}}}>Add note</Button></DialogActions></Dialog>
    {mobile ? <Drawer anchor="bottom" open={Boolean(anchorEl)} onClose={onClose} slotProps={{ paper: { sx: { borderRadius: '20px 20px 0 0', maxHeight: '85dvh', pb: 'env(safe-area-inset-bottom)' } } }}>
      <Typography sx={{ px: 2, pt: 2, fontWeight: 800 }}>{lead?.customer_name} - Actions</Typography>
      <MenuList autoFocusItem={Boolean(anchorEl)} aria-label="Lead actions">{entries}</MenuList><Button onClick={onClose} sx={{ minHeight: 44 }}>Close</Button>
    </Drawer> : <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={onClose} slotProps={{ paper: { sx: { width: 320, maxWidth: 'calc(100vw - 32px)', borderRadius: 3 } } }}>{entries}</Menu>}
    <Dialog open={Boolean(target)} onClose={() => !saving && setTarget(null)} fullWidth maxWidth="sm">
      <DialogTitle>{mode === 'inactive' ? 'Mark as inactive (On Hold)' : mode === 'cancel' ? 'Cancel scheduled survey' : mode === 'reopen' ? 'Reopen lead' : 'Change lead status'}</DialogTitle>
      <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        {mode === 'cancel' ? <Alert severity="warning">This cancels the booked visit. Quotation Sent, Negotiation and Won stages stay unchanged; earlier active leads return to Qualified. The engineer and lead owner will be notified.</Alert> : <TextField select label="Status" value={status} onChange={event => { setStatus(event.target.value); setConflict(null); setConfirmed(false); }}>{choices.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>}
        {status==='Lost'&&mode!=='cancel'&&<TextField select label="Reason (optional)" value={reasonChoice} onChange={e=>setReasonChoice(e.target.value)}><MenuItem value="">Select reason (optional)</MenuItem>{['Price too high','Chose another vendor','Roof not suitable','Not responding','Other'].map(v=><MenuItem key={v} value={v}>{v}</MenuItem>)}</TextField>}
        <TextField label={status==='Lost'&&mode!=='cancel'?'Note (optional)':'Reason (optional)'} multiline minRows={3} value={reason} onChange={event => setReason(event.target.value)} slotProps={{ htmlInput: { maxLength: 4000 } }} />
        {mode !== 'cancel' && status === 'On Hold' && <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField required fullWidth type="date" label="Revisit date (IST)" slotProps={{ inputLabel: { shrink: true } }} value={revisitDate} onChange={event => setRevisitDate(event.target.value)} />
          <TextField required fullWidth type="time" label="Revisit time (IST)" slotProps={{ inputLabel: { shrink: true } }} value={revisitTime} onChange={event => setRevisitTime(event.target.value)} />
        </Stack>}
        {conflict && <Alert severity="warning">{conflict.message}<FormControlLabel control={<Checkbox checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />} label="I reviewed the conflicting discussion and confirm this change." /></Alert>}
      </Stack></DialogContent>
      <DialogActions><Button disabled={saving} onClick={() => setTarget(null)}>Close</Button><Button variant="contained" disabled={saving || (mode !== 'cancel' && status === target?.status) || (mode !== 'cancel' && status === 'On Hold' && (!revisitDate || !revisitTime)) || Boolean(conflict && !confirmed)} onClick={save}>{saving ? 'Saving...' : mode === 'cancel' ? 'Cancel survey' : 'Save status'}</Button></DialogActions>
    </Dialog>
  </>;
}
