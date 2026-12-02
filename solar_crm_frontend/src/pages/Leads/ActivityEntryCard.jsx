import {Chip,Paper,Stack,Typography} from '@mui/material';
import ActivityEventDetails from './ActivityEventDetails';
import RelatedActivityRecord from './RelatedActivityRecord';
export function activityDate(value){if(!value)return '';let raw=value;if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value))raw=value.replace(' ','T')+'+05:30';const date=new Date(raw);if(Number.isNaN(date.getTime()))return '';return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true}).format(date).replace(/am|pm/i,v=>v.toUpperCase())+' IST';}
export default function ActivityEntryCard({entry,leadId}){return <Paper variant="outlined" sx={{p:{xs:2,sm:2.5},borderRadius:2.5,minWidth:0}}>
 <Stack direction="row" sx={{gap:1,justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap'}}><Chip size="small" label={entry.event_type}/><Typography component="time" variant="caption" sx={{flexShrink:0}}>{activityDate(entry.occurred_at||entry.created_at)}</Typography></Stack>
 <Stack direction="row" sx={{gap:1,alignItems:'center',mt:1}}><Typography variant="body2" sx={{fontWeight:700}}>{entry.actor_name||'System'}</Typography>{entry.visibility==='internal'&&<Chip size="small" label="Internal"/>}</Stack>
 {entry.text&&<Typography sx={{mt:1,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{entry.text}</Typography>}
 <ActivityEventDetails entry={entry}/><RelatedActivityRecord leadId={leadId} entry={entry}/>
 </Paper>}
