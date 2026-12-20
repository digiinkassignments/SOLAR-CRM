import {useState} from 'react';
import {Alert,Button,Dialog,DialogActions,DialogContent,DialogTitle,MenuItem,Stack,TextField,Typography} from '@mui/material';
import api from '../../api/axios';
import {portalRole} from '../../utils/portalRoles';
const leads=['customer_name','mobile_number','alternate_number','email','address','city','state','pincode','solar_requirement','required_kw','remark','lead_source','assigned_to','next_action','next_follow_up_date','next_follow_up_time'];
const customers=['customer_name','mobile_number','alternate_number','email','address','city','state','pincode','solar_requirement','notes','lead_source','assigned_to'];
const stock=['category_id','item_code','barcode','name','brand','model','description','unit','unit_price','gst_rate','hsn_code','min_stock_level','reorder_level','current_stock'];
const numberFields=new Set(['assigned_to','required_kw','category_id','unit_price','gst_rate','min_stock_level','reorder_level','current_stock']);
const aliases={name:'customer_name',phone:'mobile_number',mobile:'mobile_number',customer:'customer_name'};
export default function ImportAttachment({disabled,ensureConversation,onPrepared,user}){
 const [open,setOpen]=useState(false),[target,setTarget]=useState(portalRole(user)==='finance'?'customers':'leads'),[rows,setRows]=useState([]),[batch,setBatch]=useState(0),[selectedRow,setSelectedRow]=useState(0),[preview,setPreview]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const size=target==='stock'?25:100,current=rows.slice(batch*size,batch*size+size);
 function reset(){setRows([]);setPreview(null);setBatch(0);setSelectedRow(0);setError('');}
 async function read(event){reset();const file=event.target.files?.[0];event.target.value='';if(!file)return;
  if(file.size>5*1024*1024||! /\.(csv|xlsx)$/i.test(file.name)){setError('Choose a CSV or XLSX file up to 5 MB.');return;}
  setBusy(true);try{
   const XLSX=await import('xlsx'),workbook=XLSX.read(await file.arrayBuffer(),{type:'array',sheetRows:1002,cellFormula:false,cellHTML:false,cellDates:false}),raw=XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]],{defval:'',raw:false});
   if(!raw.length||raw.length>1000)throw Error('Choose a file with 1-1,000 rows.');
   const allowed=new Set(target==='stock'?stock:target==='customers'?customers:leads);
   setRows(raw.map(row=>{const value={};for(const [header,text]of Object.entries(row)){
    const normalized=header.trim().toLowerCase().replace(/[\s/]+/g,'_');
    const key=target==='stock'?({quantity:'current_stock',qty:'current_stock',category:'category_id'}[normalized]||normalized):(aliases[normalized]||normalized);
    if(!allowed.has(key)){if(String(text).trim())throw Error('Unsupported column: '+header);continue;}
    if(text==='')continue;if(Object.hasOwn(value,key))throw Error('Repeated mapped column: '+header);
    if(numberFields.has(key)){const n=Number(text);if(!Number.isFinite(n))throw Error('Enter a number in '+header);value[key]=n;}else value[key]=String(text).trim();
   }return value;}));
  }catch(e){setError(e.message||'Could not read file.');}finally{setBusy(false);}
 }
 async function request(prepare=false){setBusy(true);setError('');try{
  const id=await ensureConversation(),key=target==='leads'?'leads':target==='customers'?'rows':'items';
  const body={[key]:target==='stock'&&prepare?[current[selectedRow]]:current};
  const response=await api.post('/solops-ai/conversations/'+id+'/import/'+target+'/'+(prepare?'prepare':'preview'),body);
  if(prepare){onPrepared(response.data.data);setOpen(false);if(target==='stock')setSelectedRow(Math.min(selectedRow+1,current.length-1));}else setPreview(response.data.data);
 }catch(e){setError(e.response?.data?.message||e.message);}finally{setBusy(false);}}
 const invalid=preview?.data?.some(row=>row.error);
 return <><Button size="small" disabled={disabled} onClick={()=>{setError('');setOpen(true);}}>Attach spreadsheet</Button>
  <Dialog open={open} onClose={()=>{if(!busy)setOpen(false);}} fullWidth maxWidth="sm"><DialogTitle>Import attached spreadsheet</DialogTitle><DialogContent><Stack spacing={2}>
   <TextField select label="Import into" value={target} disabled={busy} onChange={event=>{setTarget(event.target.value);reset();}}>{portalRole(user)!=='finance'&&<MenuItem value="leads">Leads</MenuItem>}<MenuItem value="customers">Customers</MenuItem><MenuItem value="stock">Inventory catalogue</MenuItem></TextField>
   <Typography fontSize={13}>{target==='stock'?'Required columns: category_id, name, unit, unit_price, gst_rate, min_stock_level, reorder_level and current_stock. Enter actual values, including zero opening quantity when appropriate. Use an existing category ID. Review batches of 25 and confirm each row separately. Existing item codes and barcodes are rejected; use the item edit action for existing stock.':target==='customers'?'Required columns: customer_name, mobile_number and solar_requirement (Residential, Commercial or Industrial). Optional email and contact fields use CRM column names. Managers must supply assigned_to with an active team salesperson ID. Financial opening amounts are not accepted here. Review and confirm batches of 100. Existing duplicates are skipped.':'Use customer_name and mobile_number columns. Optional fields use CRM column names. Review and confirm batches of 100. Existing duplicate numbers are skipped.'}</Typography>
   <Alert severity="info">CSV / XLSX files are parsed on your device. Reviewed rows go directly to the CRM; file contents are not sent to Gemini. Preparing a row or batch does not import it: use its confirmation card. No automatic retries.</Alert>
   <Button component="label" variant="outlined" disabled={busy}>Choose CSV / XLSX<input hidden type="file" accept=".csv,.xlsx" onChange={read}/></Button>
   {rows.length>0&&<TextField select label="Batch" value={batch} disabled={busy} onChange={e=>{setBatch(Number(e.target.value));setSelectedRow(0);setPreview(null);}}>{Array.from({length:Math.ceil(rows.length/size)},(_,i)=><MenuItem key={i} value={i}>Rows {i*size+1}-{Math.min(rows.length,(i+1)*size)}</MenuItem>)}</TextField>}
   {preview&&<><Stack spacing={.5} sx={{maxHeight:220,overflow:'auto',p:1,border:'1px solid #E2E8F0',borderRadius:1}}>{current.map((row,index)=><Typography key={index} fontSize={12}>Row {batch*size+index+1}: {target==='stock'?`${row.name} - category ${row.category_id} - ${row.current_stock} ${row.unit} - rate ${row.unit_price} - GST ${row.gst_rate}%`:`${row.customer_name} - ${row.mobile_number}${row.email?' - '+row.email:''}`}</Typography>)}</Stack><Typography>{preview.data.length} reviewed - {preview.duplicate_count} duplicates will be skipped</Typography>{preview.data.filter(row=>row.error).map(row=><Alert severity="error" key={row.row}>Row {batch*size+row.row}: {row.error}</Alert>)}</>}
   {target==='stock'&&preview&&!invalid&&<TextField select label="Row to prepare" disabled={busy} value={selectedRow} onChange={e=>setSelectedRow(Number(e.target.value))}>{current.map((row,index)=><MenuItem key={index} value={index}>Row {batch*size+index+1}: {row.name}</MenuItem>)}</TextField>}
   {error&&<Alert severity="error">{error}</Alert>}
  </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={()=>setOpen(false)}>Close</Button><Button disabled={busy||!rows.length} onClick={()=>request(false)}>Check rows</Button><Button variant="contained" disabled={busy||!preview||invalid} onClick={()=>request(true)}>{target==='stock'?'Prepare selected row':'Prepare import'}</Button></DialogActions></Dialog>
 </>;
}
