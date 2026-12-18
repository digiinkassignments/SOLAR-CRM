import {useEffect,useState} from 'react';
import {Alert,Button,Checkbox,FormControlLabel,Paper,Stack,TextField,Typography} from '@mui/material';
import api from '../../api/axios';
const endpoint='/solops-ai/knowledge';
export default function Knowledge(){
 const [rows,setRows]=useState([]),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const failure=e=>setError(e.response?.data?.message||'Company knowledge is unavailable.');
 async function load(){try{const r=await api.get(endpoint);setRows(r.data.data);}catch(e){failure(e);}}
 useEffect(()=>{let active=true;api.get(endpoint).then(r=>{if(active)setRows(r.data.data);}).catch(e=>{if(active)setError(e.response?.data?.message||'Company knowledge is unavailable.');});return()=>{active=false;};},[]);
 async function save(){setBusy(true);try{await api.put(endpoint+'/'+draft.id,{title:draft.title,content:draft.content,active:!!draft.active});setDraft(null);setError('');await load();}catch(e){failure(e);}finally{setBusy(false);}}
 return <Stack sx={{gap:1.5,mt:2}}><Typography fontWeight={800}>Approved company knowledge</Typography><Typography fontSize={12}>Add company policies and product facts. Do not store passwords, credentials or private customer details. Knowledge never grants permissions or confirms actions.</Typography>{error&&<Alert severity="warning">{error}</Alert>}
 {rows.map(row=><Paper variant="outlined" key={row.id} sx={{p:1.5}}><Typography fontSize={13} fontWeight={700}>{row.title}</Typography><Typography fontSize={11} color="text.secondary">{row.active?'Active':'Inactive'}</Typography><Button size="small" disabled={busy} onClick={()=>setDraft({...row,active:!!row.active})}>Edit knowledge</Button></Paper>)}
 {!draft?<Button variant="outlined" disabled={busy||rows.length>=30} onClick={()=>setDraft({id:crypto.randomUUID(),title:'',content:'',active:true})}>Add knowledge</Button>:<Paper variant="outlined" sx={{p:1.5}}><Stack sx={{gap:1.5}}><TextField label="Knowledge title" size="small" value={draft.title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))} slotProps={{htmlInput:{maxLength:150}}}/><TextField label="Approved company facts" multiline minRows={5} value={draft.content} onChange={e=>setDraft(d=>({...d,content:e.target.value}))} slotProps={{htmlInput:{maxLength:4000}}}/><FormControlLabel control={<Checkbox checked={draft.active} onChange={e=>setDraft(d=>({...d,active:e.target.checked}))}/>} label="Use this knowledge in SolOps AI"/><Stack direction="row" sx={{gap:1}}><Button variant="contained" disabled={busy||!draft.title.trim()||!draft.content.trim()} onClick={save}>Save knowledge</Button><Button disabled={busy} onClick={()=>setDraft(null)}>Cancel</Button></Stack></Stack></Paper>}
 </Stack>;
}
