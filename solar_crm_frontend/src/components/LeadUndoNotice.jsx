import {useEffect,useState} from 'react';
import {Alert,Button,Snackbar,Typography} from '@mui/material';
import api from '../api/axios';
import {useAuth} from '../context/AuthContext';
export default function LeadUndoNotice(){
 const {user}=useAuth();const [items,setItems]=useState([]),[now,setNow]=useState(performance.now()),[busy,setBusy]=useState(''),[error,setError]=useState('');
 const actor=String(user?.id||'');
 useEffect(()=>{setItems([]);setError('');if(![1,2].includes(Number(user?.role_id)))return;let active=true;const add=row=>{if(!row||row.state!=='pending')return;const item={...row,until:performance.now()+Math.max(0,row.expires_ms-row.server_ms)};setNow(performance.now());setItems(old=>[...old.filter(x=>x.id!==row.id),item])};const receive=e=>add(e.detail);window.addEventListener('crm-lead-delete-pending',receive);api.get('/leads/pending-deletes').then(r=>{if(active)for(const row of r.data.data||[])add(row)}).catch(()=>{});return()=>{active=false;window.removeEventListener('crm-lead-delete-pending',receive)}},[actor,user?.role_id]);
 useEffect(()=>{if(!items.length)return;const timer=setInterval(()=>{setNow(performance.now());setItems(old=>old.filter(item=>item.until>performance.now()||item.id===busy))},100);return()=>clearInterval(timer)},[items.length,busy]);
 const current=items[0],seconds=current?Math.max(0,Math.ceil((current.until-now)/1000)):0;
 async function undo(){if(!current||busy)return;setBusy(current.id);setError('');try{await api.post(`/leads/delete-undo/${current.id}`);setItems(old=>old.filter(x=>x.id!==current.id));window.dispatchEvent(new Event('crm-assistant-action'));}catch(e){setError(e.response?.data?.message||'Undo could not complete. Check the lead list before retrying.')}finally{setBusy('')}}
 return <><Snackbar open={!!current} anchorOrigin={{vertical:'bottom',horizontal:'center'}}><Alert severity="info" variant="filled" sx={{alignItems:'center',borderRadius:2}} action={<Button color="inherit" disabled={!!busy||!seconds} onClick={undo} sx={{fontWeight:800}}>{busy?'Restoring...':`Undo (${seconds}s)`}</Button>}><Typography sx={{fontSize:13}}>Lead removed. Undo within 10 seconds.{items.length>1?` ${items.length} pending.`:''}</Typography></Alert></Snackbar><Snackbar open={!!error} autoHideDuration={6000} onClose={()=>setError('')}><Alert severity="error" onClose={()=>setError('')}>{error}</Alert></Snackbar></>;
}
