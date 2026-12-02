import {Box,Typography} from '@mui/material';
import {activityDate} from './ActivityEntryCard';
import RelatedActivityRecord from './RelatedActivityRecord';
export default function LeadHistoryEntry({entry,leadId}){
 const fields=Array.isArray(entry.details)?entry.details:[];
 const rows=[...(entry.text?[{label:entry.event_type==='Note'?'Remark':'Event',value:entry.text}]:[]),...fields];
 const date=activityDate(entry.occurred_at||entry.created_at);
 return <Box sx={{position:'relative',pl:{xs:2,sm:3},pb:3,borderLeft:'1px solid #CBD5E1','&:before':{content:'""',position:'absolute',left:-5,top:9,width:8,height:8,borderRadius:'50%',border:'2px solid #C2410C',bgcolor:'#fff'}}}>
 <Typography sx={{display:'inline-block',bgcolor:'#FFF7ED',color:'#9A3412',border:'1px solid #FFEDD5',fontSize:12,fontWeight:700,px:1.5,py:.7,mb:1.5,borderRadius:'0 4px 4px 0'}}>{entry.event_type} / {date.split(',')[0]}</Typography>
 <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'minmax(100px,1fr) minmax(180px,2.2fr) minmax(120px,1fr) minmax(110px,1fr)'},borderTop:'1px solid #EDF0F5'}}>
 {['EVENT NAME','EVENT VALUE / DETAILS','UPDATED TIME','UPDATED BY'].map(label=><Typography key={label} sx={{display:{xs:'none',sm:'block'},bgcolor:'#F8FAFC',p:1.1,fontSize:9,fontWeight:700,color:'#64748B'}}>{label}</Typography>)}
 <Box sx={{gridColumn:{sm:'1 / 3'}}}>{rows.map((row,i)=><Box key={i} sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'minmax(100px,1fr) minmax(180px,2.2fr)'},borderBottom:'1px solid #EDF0F5'}}><Typography sx={{p:1.2,fontSize:11,color:'#64748B'}}>{row.label}</Typography><Typography sx={{p:1.2,fontSize:12,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{row.value}</Typography></Box>)}</Box>
 <Typography sx={{p:1.2,fontSize:11,color:'#64748B',borderBottom:'1px solid #EDF0F5'}}>{date}{entry.visibility==='internal'?' · Internal':''}</Typography><Typography sx={{p:1.2,fontSize:12,borderBottom:'1px solid #EDF0F5'}}>{entry.actor_name||'System'}</Typography>
 </Box><RelatedActivityRecord leadId={leadId} entry={entry}/>
 </Box>;
}
