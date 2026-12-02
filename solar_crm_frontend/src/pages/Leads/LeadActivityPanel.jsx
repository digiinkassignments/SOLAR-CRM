import LeadHistoryEntry from './LeadHistoryEntry';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Alert,Button,Stack,Typography} from '@mui/material';
import api from '../../api/axios';
import ActivityEntryCard from './ActivityEntryCard';
const filters=[['all','All'],['calls','Calls'],['survey','Survey'],['status','Status'],['quotation','Quotation'],['notes','Notes']];
export default function LeadActivityPanel({leadId,timeline=false}){
 const [filter,setFilter]=useState('all'),[items,setItems]=useState([]),[page,setPage]=useState(1),[total,setTotal]=useState(0),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const sequence=useRef(0);
 const load=useCallback(async(nextPage=1)=>{const request=++sequence.current;setLoading(true);setError('');try{const response=await api.get(`/leads/${leadId}/logs`,{params:{filter,page:nextPage,limit:20}});if(request!==sequence.current)return;const result=response.data.data;setItems(previous=>nextPage===1?result.data:[...new Map([...previous,...result.data].map(e=>[e.id,e])).values()]);setTotal(result.total);setPage(nextPage);}catch(e){if(request===sequence.current)setError(e.response?.data?.message||'Could not load lead activity.');}finally{if(request===sequence.current)setLoading(false);}},[leadId,filter]);
 useEffect(()=>{setItems([]);load();return()=>{sequence.current++;};},[load]);
 useEffect(()=>{const refresh=e=>{if(Number(e.detail?.leadId)===Number(leadId))load();};window.addEventListener('lead-activity-updated',refresh);return()=>window.removeEventListener('lead-activity-updated',refresh);},[leadId,load]);
 return <Stack sx={{gap:2}}>
 <Stack direction="row" sx={{justifyContent:'space-between',alignItems:'center',gap:1,flexWrap:'wrap'}}><Typography variant="h6" sx={{fontSize:14}}>Lead Activity <Typography component="span" variant="body2">({total} updates)</Typography></Typography><Button size="small" variant="outlined" disabled={loading} onClick={()=>load()}>Refresh</Button></Stack>
 {!timeline&&<Stack direction="row" sx={{gap:1,flexWrap:'wrap'}}>{filters.map(([value,label])=><ChipButton key={value} selected={filter===value} onClick={()=>setFilter(value)}>{label}</ChipButton>)}</Stack>}
 {error&&<Alert severity="error">{error}</Alert>}
 {items.map(entry=>timeline?<LeadHistoryEntry key={entry.id} entry={entry} leadId={leadId}/>:<ActivityEntryCard key={entry.id} entry={entry} leadId={leadId}/>)}
 {loading&&<Typography>Loading activity...</Typography>}
 {!loading&&!items.length&&!error&&<Typography>No activity recorded.</Typography>}
 {items.length<total&&<Button variant="outlined" disabled={loading} onClick={()=>load(page+1)}>Load more</Button>}
 </Stack>;
}
function ChipButton({selected,...props}){return <Button size="small" variant={selected?'contained':'outlined'} sx={{borderRadius:5}} {...props}/>;}
