import {useEffect,useRef,useState} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {Alert,Box,Button,Chip,CircularProgress,Dialog,DialogActions,DialogContent,DialogTitle,Drawer,Fab,IconButton,Tooltip,useMediaQuery,MenuItem,Stack,Switch,TextField,Typography} from '@mui/material';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import SendOutlined from '@mui/icons-material/SendOutlined';
import MicOutlined from '@mui/icons-material/MicOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import OpenInNewOutlined from '@mui/icons-material/OpenInNewOutlined';
import ArrowForwardOutlined from '@mui/icons-material/ArrowForwardOutlined';
import RestartAltOutlined from '@mui/icons-material/RestartAltOutlined';
import CrmAssistantCreateLead from './CrmAssistantCreateLead';
import {AiAnalysis,VerifiedChart,PerformanceResult} from './CrmAssistantInsights';
import api from '../api/axios';
import {useAuth} from '../context/AuthContext';

const currency=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(v)||0);
const prompts=['Show my latest leads',"Show today's follow-ups","Show this month's sales",'Show my sales team'];
const card={p:1.5,border:'1px solid #E2E8F0',borderRadius:2,bgcolor:'#fff'};
function ActionEditor({data,run,busy}) {
  const [leads,setLeads]=useState(data.leads),[employees,setEmployees]=useState(data.employees),[leadQuery,setLeadQuery]=useState(data.lead_query||''),[employeeQuery,setEmployeeQuery]=useState(data.employee_query||'');
  const [form,setForm]=useState({...data.draft,type:data.type,lead_id:data.leads.length===1?data.leads[0].id:'',employee_id:data.employees.length===1?data.employees[0].id:''});
  const [error,setError]=useState(''),[finding,setFinding]=useState(false);
  const set=(k,v)=>setForm(old=>({...old,[k]:v}));
  async function lookup(){setFinding(true);setError('');try{const r=await api.post('/assistant/lookup',{lead_query:leadQuery,employee_query:employeeQuery});setLeads(r.data.data.leads);setEmployees(r.data.data.employees);set('lead_id',r.data.data.leads.length===1?r.data.data.leads[0].id:'');set('employee_id',r.data.data.employees.length===1?r.data.data.employees[0].id:'');}catch(e){setError(e.response?.data?.message||'Lookup failed.');}finally{setFinding(false);}}
  return <Stack sx={{gap:1.5,mt:1}}>
    <Typography fontSize={12} color="text.secondary">{data.text}</Typography>
    {error&&<Alert severity="error">{error}</Alert>}
    <TextField size="small" label="Lead name, phone or LD code" value={leadQuery} onChange={e=>setLeadQuery(e.target.value)}/>
    {data.type==='assign'&&<TextField size="small" label="Salesperson name" value={employeeQuery} onChange={e=>setEmployeeQuery(e.target.value)}/>}
    <Button variant="outlined" disabled={busy||finding} onClick={lookup}>{finding?'Searching…':'Search records'}</Button>
    <TextField size="small" select label="Select exact lead" value={form.lead_id} onChange={e=>set('lead_id',e.target.value)}><MenuItem value="">Choose a lead</MenuItem>{leads.map(l=><MenuItem key={l.id} value={l.id}>{l.lead_code} · {l.customer_name}</MenuItem>)}</TextField>
    {data.type==='assign'&&<TextField size="small" select label="Assign to" value={form.employee_id} onChange={e=>set('employee_id',e.target.value)}><MenuItem value="">Choose salesperson</MenuItem>{employees.map(u=><MenuItem key={u.id} value={u.id}>{u.full_name} - #{u.id}</MenuItem>)}</TextField>}
    {data.type==='status'&&<TextField size="small" select label="New lead status" value={form.status||''} onChange={e=>set('status',e.target.value)}><MenuItem value="">Choose status</MenuItem>{['New Lead','Contacted','Qualified','Site Survey Scheduled','Site Survey Done','Quotation Sent','Negotiation','Won','On Hold','Lost','Invalid'].map(status=><MenuItem key={status} value={status}>{status}</MenuItem>)}</TextField>}
    {(data.type==='followup'||data.type==='status'&&form.status==='On Hold')&&<Box sx={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:1}}><TextField size="small" label="Date - IST" type="date" value={form.date||''} onChange={e=>set('date',e.target.value)} slotProps={{inputLabel:{shrink:true}}}/><TextField size="small" label="Time - IST" type="time" value={form.time||''} onChange={e=>set('time',e.target.value)} slotProps={{inputLabel:{shrink:true}}}/></Box>}
    {data.type==='followup'&&<TextField size="small" label="Next action" value={form.next_action||''} onChange={e=>set('next_action',e.target.value)} slotProps={{htmlInput:{maxLength:255}}}/>}
    {data.type!=='assign'&&<TextField size="small" label={data.type==='remark'?'Internal note':'Internal note (optional)'} multiline minRows={2} value={form.note||''} onChange={e=>set('note',e.target.value)} slotProps={{htmlInput:{maxLength:1500}}}/>}
    <Button variant="contained" disabled={busy||!form.lead_id||(data.type==='assign'&&!form.employee_id)} onClick={()=>run('/assistant/preview',form,'preview')}>Review change</Button>
    <Typography fontSize={11} color="text.secondary">No match? Refine the search. Similar names need an explicit selection.</Typography>
  </Stack>;
}
function Result({data,run,busy,openLead,openRecord}) {
  if(data.kind==='create_lead_draft')return <CrmAssistantCreateLead data={data} run={run} busy={busy}/>;
  if(data.kind==='performance')return <PerformanceResult data={data}/>;
  if(data.kind==='aggregate')return <Box><Typography sx={{fontSize:14,fontWeight:700}}>{data.text}</Typography><Typography sx={{fontSize:11,color:'#64748B'}}>{data.total} records | {data.period?`${data.period.from} to ${data.period.to}`:'All time'} | {data.scope}</Typography><VerifiedChart rows={data.rows} chart={data.chart||'bar'} title={data.text}/>{data.truncated&&<Typography sx={{fontSize:11}}>Showing up to 40 groups; total includes all matching records.</Typography>}</Box>;
  if(data.kind==='records')return <Stack sx={{gap:1.5}}><Typography sx={{fontSize:13,fontWeight:700}}>{data.text}</Typography>{data.rows.map(row=><Box key={row.id} sx={card}>{data.fields.filter(f=>row[f]!=null).map(f=><Typography key={f} sx={{fontSize:12,overflowWrap:'anywhere'}}><strong>{f.replaceAll('_',' ')}:</strong> {String(row[f])}</Typography>)}<Button size="small" variant="outlined" sx={{mt:1}} onClick={()=>openRecord(data.module,row)}>Open record</Button></Box>)}<Typography sx={{fontSize:10,color:'#64748B'}}>Verified CRM records. {data.scope}. {data.date_basis}.</Typography></Stack>;
  if(data.kind==='lead_detail')return <Stack sx={{gap:1.5}}><Typography sx={{fontSize:14,fontWeight:700}}>{data.text}</Typography><Chip size="small" label={data.lead.effective_status}/><Typography sx={{fontSize:12}}>Assigned to: {data.lead.assigned_to_name||'Unassigned'}</Typography><Typography sx={{fontSize:12}}>Next step: {data.lead.next_step?.label||'Not recorded'}{data.lead.next_step?.at?' - '+data.lead.next_step.at:''}</Typography>{data.lead.quotation&&<Typography sx={{fontSize:12}}>Quotation: {data.lead.quotation.number} - {data.lead.quotation.status} - {currency(data.lead.quotation.amount)}</Typography>}<Typography sx={{fontSize:11,fontWeight:700}}>RECENT ACTIVITY (up to 12 records)</Typography>{data.history.map((h,i)=><Box key={i} sx={card}><Typography sx={{fontSize:12,fontWeight:700}}>{h.action_type} {h.new_value?' - '+h.new_value:''}</Typography><Typography sx={{fontSize:12,whiteSpace:'pre-wrap'}}>{h.remark}</Typography><Typography sx={{fontSize:10,color:'#64748B'}}>{new Date(h.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</Typography></Box>)}<Button variant="outlined" onClick={()=>openLead(data.lead_id)}>Open lead</Button></Stack>;

  if(data.kind==='preview')return <Box sx={card}><Chip size="small" label={data.done?"Change applied":"Awaiting confirmation"} sx={{bgcolor:'#FFF1E8',color:'#9A3412',mb:1}}/><Typography fontWeight={700} fontSize={14}>{data.text}</Typography>{data.fields&&<Box sx={{my:1.5,p:1.5,bgcolor:'#F8FAFC',borderRadius:2}}>{[['Name',data.fields.customer_name],['Mobile',data.fields.mobile_number],['Email',data.fields.email||'Not provided'],['City',data.fields.city||'Not provided'],['Status',data.fields.status],['Assigned to',data.fields.assigned_to?'Salesperson #'+data.fields.assigned_to:'Unassigned'],['Next action',data.fields.next_action],['Follow-up',data.fields.next_follow_up_date+' '+data.fields.next_follow_up_time+' IST']].map(([label,value])=><Typography key={label} sx={{fontSize:12,mb:.5,overflowWrap:'anywhere'}}><strong>{label}:</strong> {value}</Typography>)}</Box>}{data.note&&<Typography fontSize={12} sx={{mt:1}}>Note: {data.note}</Typography>}<Typography fontSize={11} color="text.secondary" sx={{my:1}}>Valid for 10 minutes. Current permissions and lead state are checked again.</Typography><Button fullWidth variant="contained" disabled={busy||data.done} onClick={()=>run('/assistant/confirm',{id:data.id},'done',data.id)}>{data.done?'Applied':'Confirm change'}</Button></Box>;
  if(data.kind==='draft')return <ActionEditor data={data} run={run} busy={busy}/>;
  if(data.kind==='basis')return <Stack sx={{gap:1,}}><Typography fontSize={14}>{data.text}</Typography>{[['invoiced','Issued invoices'],['receipts','Actual collections'],['accepted_quotations','Accepted quotations']].map(([basis,label])=><Button variant="outlined" key={basis} disabled={busy} onClick={()=>run('/assistant/report',{...data.request_context?.plan,basis,from:data.from,to:data.to,message:data.request_context?.message})}>{label}</Button>)}</Stack>;
  if(data.kind==='report')return <Stack sx={{gap:1.2,}}>
    <Typography fontSize={12} fontWeight={700}>{data.label}</Typography>
    <Typography fontSize={27} fontWeight={800} color="#C2410C">{currency(data.amount)}</Typography>
    <Typography fontSize={12}>{data.from} → {data.to} · {data.records} records</Typography><Chip size="small" label={data.scope}/>
    <VerifiedChart rows={data.rows} chart={data.chart||'bar'} unit="INR" title="Sales report"/>
    {data.attribution&&<Typography sx={{fontSize:10,color:'#64748B'}}>{data.attribution}</Typography>}
    <Typography fontSize={11} color="text.secondary">Calculated from saved CRM records. {new Date(data.generated_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</Typography>
  </Stack>;
  return <Stack sx={{gap:1,}}>
    {data.text&&<Typography sx={{fontSize:14,fontWeight:data.kind==='done'?700:400,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{data.text}</Typography>}
    {data.kind==='followups'&&<Typography fontSize={12}>{data.from} → {data.to} · {data.total} scheduled · showing up to {data.limit}</Typography>}
    {data.rows?.map((row,i)=><Box key={row.id||i} sx={{...card,p:1.25}}><Stack direction="row" sx={{gap:1,alignItems:'center',}}><Box sx={{flex:1,minWidth:0}}><Typography fontSize={13} fontWeight={700}>{row.lead_code?`${row.lead_code} · `:''}{row.customer_name||row.full_name}</Typography><Typography fontSize={11} color="text.secondary">{row.status||''}{row.assigned_to_name?` · ${row.assigned_to_name}`:''}{data.kind==='team'?`Salesperson #${row.id}`:''}</Typography>{data.kind==='followups'&&<Typography fontSize={12}>{row.date} {row.time} IST · {row.next_action||'Not recorded'}</Typography>}</Box>{data.kind!=='team'&&<IconButton aria-label={`Open ${row.lead_code||'lead'}`} size="small" onClick={()=>openLead(row.id)}><OpenInNewOutlined fontSize="small"/></IconButton>}</Stack></Box>)}
    {data.rows?.length===0&&<Typography fontSize={12} color="text.secondary">No matching records in your allowed scope.</Typography>}
    {data.more&&<Typography fontSize={11}>More matches exist. Refine your search.</Typography>}
    {data.kind==='done'&&data.module&&data.module!=='leads'&&<Button size="small" variant="outlined" onClick={()=>openRecord(data.module,{id:data.record_id})}>Open workspace</Button>}
    {data.lead_id&&<Button size="small" variant="outlined" onClick={()=>openLead(data.lead_id)}>{data.kind==='done'&&data.lead_code?'Edit remaining details':'Open lead'}</Button>}
  </Stack>;
}
export default function CrmAssistant({initialOpen=false}){
  const {user}=useAuth(),location=useLocation(),navigate=useNavigate();
  const desktop=useMediaQuery('(min-width:900px)');
  const lastRequest=useRef(null);
  const [open,setOpen]=useState(initialOpen),[messages,setMessages]=useState([]),[input,setInput]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[config,setConfig]=useState(null),[settings,setSettings]=useState(false),[key,setKey]=useState(''),[model,setModel]=useState(''),[enabled,setEnabled]=useState(true);
  const scroll=useRef(),request=useRef(0),inflight=useRef(false),speech=useRef(null);
  const [listening,setListening]=useState(false);
  useEffect(()=>()=>speech.current?.abort(),[]);
  useEffect(()=>{if(!open)speech.current?.abort();},[open]);
  function dictate(){
    if(listening){speech.current?.stop();return;}
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Recognition){setError('Voice input is unavailable in this browser. Type your request or use Chrome.');return;}
    const recognition=new Recognition();speech.current=recognition;recognition.lang='hi-IN';recognition.interimResults=false;recognition.maxAlternatives=1;
    recognition.onresult=e=>setInput(old=>(old+' '+e.results[0][0].transcript).trim().slice(0,2000));
    recognition.onerror=e=>{if(e.error!=='aborted')setError('Voice input failed. Check microphone permission or type your request.');};
    recognition.onend=()=>setListening(false);setError('');try{recognition.start();setListening(true);}catch{setListening(false);setError('Microphone could not start. Please type your request.');}
  }
  const allowed=user&&[1,2,3].includes(Number(user.role_id))&&!['/login','/enquire','/forgot-password','/reset-password'].some(p=>location.pathname.startsWith(p));
  useEffect(()=>{request.current++;inflight.current=false;setOpen(false);setMessages([]);setInput('');setKey('');setConfig(null);setBusy(false);},[user?.id,user?.role_id]);
  useEffect(()=>{scroll.current?.scrollIntoView({behavior:'smooth'});},[messages,busy,error]);
  async function load(){try{const r=await api.get('/assistant/settings');setConfig(r.data.data);setModel(r.data.data.model||'');setEnabled(r.data.data.enabled);}catch(e){setError(e.response?.data?.message||'Assistant configuration unavailable.');}}
  useEffect(()=>{if(initialOpen&&allowed){setOpen(true);void load();}},[initialOpen,user?.id]);
  async function show(){setOpen(true);setError('');await load();}
  async function run(path,body,kind,actionId){
    if(inflight.current)return;inflight.current=true;setBusy(true);setError('');lastRequest.current={path,body,kind,actionId};const version=request.current;
    try{const r=await api.post(path,body);if(version!==request.current)return;
      if(!r.data.success)throw new Error(r.data.message||'Request failed.');
      if(actionId)setMessages(old=>old.map(m=>m.data?.id===actionId?{...m,data:{...m.data,done:true}}:m));
      setMessages(old=>[...old,{id:crypto.randomUUID(),role:'assistant',data:{...r.data.data,...(kind?{kind}:{} )}}]);
      if(kind==='done'||r.data.data?.kind==='done')window.dispatchEvent(new Event('crm-assistant-action'));
      return true;
    }catch(e){if(version===request.current)setError(e.response?.data?.message||e.message||'Request failed.');}finally{if(version===request.current){setBusy(false);inflight.current=false;}}
  }
  function send(text=input){if(!text.trim()||busy||inflight.current)return;const value=text.trim();const history=messages.slice(-6).map(m=>m.role==='user'?'User: '+m.text:'Assistant context: '+JSON.stringify({text:m.data.text,request:m.data.request_context,records:m.data.rows?.slice(0,5).map(r=>({id:r.id,lead_code:r.lead_code,name:r.customer_name||r.full_name})),lead_id:m.data.lead_id,owner:m.data.owner,lead:m.data.lead,analysis:m.data.analysis?.summary}));setMessages(old=>[...old,{id:crypto.randomUUID(),role:'user',text:value}]);setInput('');run('/assistant/chat',{message:value,history,request_id:crypto.randomUUID()});}
  function openLead(id){navigate(`${Number(user.role_id)===2?'/manager':Number(user.role_id)===3?'/sales':''}/leads/${id}`);setOpen(false);}
  function openRecord(module,row){if(module==='leads'){openLead(row.id);return;}const prefix=Number(user.role_id)===2?'/manager':Number(user.role_id)===3?'/sales':'';const path=module==='surveys'?'/leads?view='+row.lead_id:module==='subsidies'?'/subsidies/'+(row.lead_id||row.id):module==='loans'?'/subsidies/loans?search='+encodeURIComponent(row.customer_name||''):['quotations','invoices'].includes(module)?'/'+module+'?search='+encodeURIComponent(row.quotation_number||row.invoice_number||''):'/'+module+'/'+row.id;navigate(prefix+path);setOpen(false);}
  async function saveSettings(){if(busy)return;setBusy(true);setError('');try{await api.put('/assistant/settings',{api_key:key,model,enabled});setKey('');setSettings(false);await load();}catch(e){setError(e.response?.data?.message||'Settings could not be saved.');}finally{setBusy(false);}}
  if(!allowed)return null;
  return <>
    <Fab variant="extended" aria-label="Open CRM AI assistant" onClick={show} sx={{position:'fixed',right:{xs:16,md:24},bottom:'calc(24px + env(safe-area-inset-bottom, 0px))',zIndex:1100,bgcolor:'#C2410C',color:'#fff',border:'1px solid #FED7AA',boxShadow:'0 4px 18px #0F172A24','&:hover':{bgcolor:'#9A3412'},gap:1,textTransform:'none',fontWeight:700}}><AutoAwesomeOutlined/>CRM AI</Fab>
    <Drawer anchor="right" variant={desktop?'persistent':'temporary'} open={open} onClose={()=>setOpen(false)} slotProps={{paper:{sx:{width:{xs:'100%',sm:460},maxWidth:'100vw',height:{xs:'100dvh',md:'calc(100dvh - 32px)'},top:{xs:0,md:16},right:{xs:0,md:16},border:'1px solid #E2E8F0',borderRadius:{xs:0,md:3},boxShadow:'0 12px 48px #0F172A18',display:'flex',overflow:'hidden'}}}}>
      <Box role="dialog" aria-label="CRM AI assistant" sx={{display:'flex',flexDirection:'column',height:'100%',minHeight:0,fontFamily:"'Plus Jakarta Sans', system-ui, sans-serif",'& .MuiTypography-root':{lineHeight:1.6},'& .MuiButton-root':{fontSize:'13px',minHeight:40,px:2,py:1,borderRadius:2,boxShadow:'none',textTransform:'none'},'& .MuiIconButton-root':{width:36,height:36,flexShrink:0},'& .MuiSvgIcon-root':{fontSize:20},'& .MuiInputBase-root':{fontSize:'14px'},'& .MuiInputLabel-root':{fontSize:'13px'}}}>
        <Stack direction="row" sx={{gap:1.25,alignItems:'center',px:2.5,py:2,borderBottom:'1px solid #E2E8F0',bgcolor:'#fff'}}>
          <Box sx={{display:'grid',placeItems:'center',width:36,height:36,borderRadius:2,bgcolor:'#FFF1E8',color:'#C2410C'}}><AutoAwesomeOutlined/></Box>
          <Box sx={{flex:1,minWidth:0}}><Typography sx={{fontSize:15,fontWeight:700}}>CRM AI assistant</Typography><Typography sx={{fontSize:11,color:'#64748B'}}>Your global CRM assistant</Typography></Box>
          {messages.length>0&&<Tooltip title="New conversation"><IconButton aria-label="New conversation" disabled={busy} onClick={()=>{setMessages([]);setError('');lastRequest.current=null;}}><RestartAltOutlined/></IconButton></Tooltip>}
          {config?.can_configure&&<Tooltip title="AI settings"><IconButton aria-label="AI settings" onClick={()=>{setKey('');setSettings(true);}}><SettingsOutlined/></IconButton></Tooltip>}
          <Tooltip title="Close assistant"><IconButton aria-label="Close CRM AI assistant" onClick={()=>setOpen(false)}><CloseOutlined/></IconButton></Tooltip>
        </Stack>
        <Box sx={{flex:1,minHeight:0,overflowY:'auto',px:2.5,py:2,bgcolor:'#fff',display:'flex',flexDirection:'column'}} aria-live="polite">
          {config&&(!config.configured||!config.enabled)&&<Alert severity="warning" sx={{mb:2,fontSize:13}}>Assistant {config.enabled?'needs an API key':'is disabled'}. Ask your admin to configure AI settings.</Alert>}
          {!messages.length&&<Stack sx={{gap:3,my:'auto',py:3}}>
            <Box><Typography sx={{fontSize:11,fontWeight:700,color:'#C2410C',letterSpacing:1,mb:1}}>YOUR CRM WORKSPACE</Typography><Typography sx={{fontSize:23,fontWeight:700,letterSpacing:'-.5px',mb:1}}>How can I help you today?</Typography><Typography sx={{fontSize:13,color:'#64748B'}}>Ask about CRM records, analyze sales, create graphs and manage supported workflows across your modules.</Typography></Box>
            <Stack sx={{gap:1.25,}}>{prompts.map(p=><Button variant="outlined" key={p} disabled={busy} onClick={()=>send(p)} endIcon={<ArrowForwardOutlined/>} sx={{justifyContent:'space-between',textAlign:'left',color:'#334155',borderColor:'#E2E8F0',minHeight:'48px !important',bgcolor:'#fff','&:hover':{bgcolor:'#FFF7ED',borderColor:'#FDBA74',transform:'none',boxShadow:'none'}}}>{p}</Button>)}</Stack>
            <Typography sx={{fontSize:11,color:'#64748B'}}>Tell me what to change. I will ask for missing details here and save through your CRM permissions. No separate action forms.</Typography>
          </Stack>}
          {messages.map(m=><Box key={m.id} sx={{mb:2.5,ml:m.role==='user'?3:0,...(m.role==='user'?{p:1.75,bgcolor:'#FFF4EC',border:'1px solid #FFEDD5',borderRadius:2.5}:{py:1}),overflowWrap:'anywhere'}}>{m.role==='user'?<Typography sx={{fontSize:13,whiteSpace:'pre-wrap'}}>{m.text}</Typography>:<><AiAnalysis data={m.data}/><Result data={m.data} run={run} busy={busy} openLead={openLead} openRecord={openRecord}/></>}</Box>)}
          {busy&&<Stack direction="row" sx={{gap:1.25,alignItems:'center',py:2}}><CircularProgress size={16}/><Typography sx={{fontSize:12,color:'#64748B'}}>Checking your CRM...</Typography></Stack>}
          {error&&<Alert severity="error" sx={{mt:1.5,fontSize:12}} action={lastRequest.current&&!busy?<Button size="small" color="inherit" onClick={()=>{const r=lastRequest.current;run(r.path,r.body,r.kind,r.actionId);}}>Retry</Button>:undefined}>{error}</Alert>}<div ref={scroll}/>
        </Box>
        <Box sx={{px:2.5,pt:1,pb:'calc(16px + env(safe-area-inset-bottom, 0px))',bgcolor:'#fff'}}>
          <Box component="form" onSubmit={e=>{e.preventDefault();send();}} sx={{border:'1px solid #CBD5E1',borderRadius:3,p:1.5,'&:focus-within':{borderColor:'#EA580C',boxShadow:'0 0 0 2px #FFF1E8'}}}>
            <TextField fullWidth multiline minRows={2} maxRows={4} variant="standard" placeholder="Ask about your CRM..." value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send();}}} slotProps={{input:{disableUnderline:true},htmlInput:{maxLength:2000,'aria-label':'Ask your CRM',style:{fontFamily:'inherit',fontSize:14,lineHeight:1.6,padding:0}}}}/>
            <Stack direction="row" sx={{alignItems:'center',justifyContent:'space-between',mt:1}}><Stack direction="row" sx={{gap:.75,alignItems:'center',}}><Tooltip title="Dictate, then review before sending"><IconButton aria-label="Dictate CRM request" disabled={busy} onClick={dictate} color={listening?'error':'default'}><MicOutlined/></IconButton></Tooltip><Typography sx={{fontSize:10,color:listening?'#DC2626':'#64748B'}}>{listening?'Listening...':'CRM records | IST'}</Typography></Stack><IconButton type="submit" aria-label="Send CRM request" disabled={busy||!input.trim()} sx={{bgcolor:'#C2410C',color:'#fff',borderRadius:2,'&:hover':{bgcolor:'#9A3412'},'&.Mui-disabled':{bgcolor:'#F1F5F9',color:'#94A3B8'}}}><SendOutlined/></IconButton></Stack>
          </Box>
          <Stack direction="row" sx={{alignItems:'center',justifyContent:'space-between',mt:1}}><Tooltip title="Your request and permitted CRM facts are shared with the configured AI provider for analysis. CRM permissions control every result."><Typography sx={{fontSize:10,color:'#64748B'}}>AI analyzes your permitted CRM data</Typography></Tooltip><Button size="small" disabled={busy||!messages.length} sx={{minHeight:'28px !important',p:'2px 4px !important',fontSize:'11px !important'}} onClick={()=>{request.current++;setMessages([]);setError('');lastRequest.current=null;}}>Clear chat</Button></Stack>
        </Box>
      </Box>
    </Drawer>
    <Dialog open={settings} onClose={()=>{if(!busy){setSettings(false);setKey('');}}} fullWidth maxWidth="sm"><DialogTitle>CRM AI settings</DialogTitle><DialogContent><Stack sx={{gap:2,pt:1}}><Alert severity="info">Gemini key is stored encrypted on the backend. Leave blank to keep the saved/server key. Never paste it into chat.</Alert><Typography fontSize={13}>Provider: Gemini · {config?.configured?'Key available':'Not configured'}</Typography><Stack direction="row" sx={{alignItems:'center',}}><Switch checked={enabled} onChange={e=>setEnabled(e.target.checked)}/><Typography>Enable CRM assistant</Typography></Stack><TextField label="Gemini model ID" value={model} onChange={e=>setModel(e.target.value)}/><TextField label="API key (optional replacement)" type="password" autoComplete="new-password" value={key} onChange={e=>setKey(e.target.value)}/>{error&&<Alert severity="error">{error}</Alert>}</Stack></DialogContent><DialogActions><Button variant="outlined" disabled={busy} onClick={()=>{setSettings(false);setKey('');}}>Cancel</Button><Button variant="contained" disabled={busy} onClick={saveSettings}>Save AI settings</Button></DialogActions></Dialog>
  </>;
}
