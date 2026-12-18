import {useState} from 'react';
import {Alert,Button,Dialog,DialogActions,DialogContent,DialogTitle,MenuItem,Stack,TextField,Typography} from '@mui/material';
import api from '../../api/axios';

// Files go directly to the existing private CRM upload routes, never the provider.
export default function EvidenceAttachment({disabled}){
 const [open,setOpen]=useState(false),[target,setTarget]=useState('survey'),[id,setId]=useState(''),[category,setCategory]=useState('site_photo'),[file,setFile]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(null);
 async function upload(){
  if(!file||!/^\d+$/.test(id)||Number(id)<1)return;
  setBusy(true);setError('');setSaved(null);
  try{
   const body=new FormData();body.append('file',file);if(target==='survey')body.append('category',category);
   const path=target==='survey'?`/surveys/${id}/documents`:`/field-work/entries/${id}/files`;
   const result=await api.post(path,body,{headers:{'Content-Type':undefined}});
   setSaved(result.data.message||'Evidence saved to the selected CRM record.');setFile(null);
  }catch(e){const status=Number(e.response?.status);if(!status||status>=500||status===408){setFile(null);setError('Upload completion could not be verified. Check the selected CRM record before choosing this file again.');}else setError(e.response?.data?.message||'The CRM rejected this upload. Check the file and selected record.');}finally{setBusy(false);}
 }
 return <><Button size="small" disabled={disabled} onClick={()=>{setError('');setSaved(null);setOpen(true);}}>Attach photo / document</Button><Dialog open={open} onClose={()=>{if(!busy)setOpen(false);}} fullWidth maxWidth="sm"><DialogTitle>Attach CRM evidence</DialogTitle><DialogContent><Stack spacing={2}>
  <Alert severity="info">The file stays in your company CRM and is not sent to Gemini. Existing record permissions and upload rules apply. Uploading does not approve or complete work.</Alert>
  <TextField select label="Attach to" value={target} disabled={busy} onChange={e=>{setTarget(e.target.value);setId('');setSaved(null);}}><MenuItem value="survey">Survey document</MenuItem><MenuItem value="field">My field-work draft</MenuItem></TextField>
  <TextField label={target==='survey'?'Survey ID':'Field-work draft entry ID'} value={id} disabled={busy} onChange={e=>{setId(e.target.value);setSaved(null);}} slotProps={{htmlInput:{inputMode:'numeric',maxLength:12}}} helperText="Use the actual record ID from the CRM. Verify the destination before uploading."/>
  {target==='survey'&&<TextField select label="Document category" value={category} disabled={busy} onChange={e=>setCategory(e.target.value)}><MenuItem value="site_photo">Site photo</MenuItem><MenuItem value="electricity_bill">Electricity bill</MenuItem><MenuItem value="aadhaar">Aadhaar</MenuItem><MenuItem value="bank_passbook">Bank passbook</MenuItem></TextField>}
  <Button component="label" variant="outlined" disabled={busy}>Choose photo / PDF<input hidden type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{const selected=e.target.files?.[0];e.target.value='';setError('');setSaved(null);if(!selected)return;if(selected.size>8*1024*1024){setFile(null);setError('Choose one file up to 8 MB.');return;}setFile(selected);}}/></Button>
  {file&&<Typography sx={{overflowWrap:'anywhere'}}>{file.name} · {Math.ceil(file.size/1024)} KB</Typography>}{error&&<Alert severity="error">{error}</Alert>}{saved&&<Alert severity="success">{saved}</Alert>}
 </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={()=>setOpen(false)}>Close</Button><Button variant="contained" disabled={busy||!file||!/^\d+$/.test(id)||Number(id)<1} onClick={upload}>{busy?'Uploading…':'Upload to selected record'}</Button></DialogActions></Dialog></>;
}
