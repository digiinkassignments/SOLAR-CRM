import { Stack, Typography } from '@mui/material';

export default function LeadActivitySummary({ lead }) {
  const activity = lead.latest_activity;
  const survey = lead.next_survey;
  const date = value => value ? new Date(value).toLocaleDateString('en-IN') : 'Not scheduled';
  return <Stack spacing={0.75} sx={{ py: 1, overflowWrap: 'anywhere' }}>
    <Typography variant="body2"><strong>Latest activity:</strong> {activity ? `${activity.action_type} · ${activity.actor_name} · ${new Date(activity.created_at).toLocaleString('en-IN')}` : 'No activity recorded'}</Typography>
    <Typography variant="body2"><strong>Next step:</strong> {survey ? `Survey: ${date(survey.scheduled_date)}, ${survey.scheduled_time || 'Time not set'} · Engineer: ${survey.engineer_name || 'Unassigned'}` : lead.next_action || 'Not scheduled'}</Typography>
    <Typography variant="body2"><strong>Added by:</strong> {lead.created_by_name || 'Not recorded'} · <strong>Assigned to:</strong> {lead.assigned_to_name || 'Unassigned'}</Typography>
  </Stack>;
}
