import {useState} from 'react';
import {Alert,Button,Box,MenuItem,Stack,TextField,Typography} from '@mui/material';
export default function CrmAssistantCreateLead({data,run,busy}){
 const [requestId]=useState(()=>crypto.randomUUID());
 const [saved,setSaved]=useState(false);
 const [form,setForm]=useState({...data.draft,type:'create_lead',employee_id:''});
 const set=(key,value)=>setForm(old=>({...old,[key]:value}));
 let phone=String(form.mobile_number||'').replace(/[\s()+.-]/g,'');if(phone.length===12&&phone.startsWith('91'))phone=phone.slice(2);else if(phone.length===11&&phone.startsWith('0'))phone=phone.slice(1);
 const validPhone=/^[6-9]\d{9}$/.test(phone);
 const fields=[['customer_name','Customer name',150],['mobile_number','Mobile number',18],];
 return <Stack sx={{gap:1.75}}>
  <Typography sx={{fontSize:15,fontWeight:700}}>Create a new lead</Typography>
  <Typography sx={{fontSize:12,color:'#64748B'}}>Complete the required starting details to add this lead. You can edit the remaining details afterwards.</Typography>
  {fields.map(([key,label,maxLength])=><TextField key={key} size="small" label={label} value={form[key]||''} onChange={e=>set(key,e.target.value)} error={key==='mobile_number'&&!!form.mobile_number&&!validPhone} slotProps={{htmlInput:{maxLength,inputMode:key==='mobile_number'?'tel':key==='email'?'email':'text'}}} helperText={key==='mobile_number'?(form.mobile_number&&!validPhone?'Enter a valid 10-digit Indian mobile number. The supplied number has not been shortened.':'Valid Indian mobile: 10 digits, or include +91.'):''}/>)}
  {data.role_id!==3&&<TextField size="small" select label="Assign salesperson" value={form.employee_id} onChange={e=>set('employee_id',e.target.value)}><MenuItem value="">{data.role_id===2?'Choose your team member':'Unassigned'}</MenuItem>{data.employees.map(u=><MenuItem key={u.id} value={u.id}>{u.full_name} - #{u.id}</MenuItem>)}</TextField>}
  {data.role_id===3&&<Alert severity="info" sx={{fontSize:12}}>This lead will be assigned to you.</Alert>}
  <Typography sx={{fontSize:12,fontWeight:700,mt:.5}}>First follow-up</Typography>
  <Typography sx={{fontSize:11,color:'#64748B'}}>This CRM requires a next action and an exact follow-up date/time for active leads.</Typography>
  <TextField size="small" label="Next action" value={form.next_action||''} onChange={e=>set('next_action',e.target.value)} slotProps={{htmlInput:{maxLength:255}}}/>
  <Box sx={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:1}}><TextField size="small" label="Date - IST" type="date" value={form.date||''} onChange={e=>set('date',e.target.value)} slotProps={{inputLabel:{shrink:true}}}/><TextField size="small" label="Time - IST" type="time" value={form.time||''} onChange={e=>set('time',e.target.value)} slotProps={{inputLabel:{shrink:true}}}/></Box>
  <TextField size="small" label="Internal note (optional)" multiline minRows={2} value={form.note||''} onChange={e=>set('note',e.target.value)} slotProps={{htmlInput:{maxLength:1500}}}/>
  <Typography sx={{fontSize:11,color:'#64748B'}}>New Lead | Pending interest | Medium priority | Other source | Residential</Typography>
  <Button variant="contained" disabled={busy||saved||!form.customer_name?.trim()||!validPhone||!form.date||!form.time||!form.next_action?.trim()||(data.role_id===2&&!form.employee_id)} onClick={async()=>{if(await run('/assistant/create-lead',{...form,request_id:requestId},'done'))setSaved(true)}}>{saved?'Lead added':'Add lead'}</Button>
 </Stack>;
}
