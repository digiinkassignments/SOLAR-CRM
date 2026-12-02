import {useEffect,useState} from 'react';
import {Alert,Box,Button,Checkbox,CircularProgress,FormControlLabel,MenuItem,Paper,Stack,TextField,Typography} from '@mui/material';
import SolarPowerOutlined from '@mui/icons-material/SolarPowerOutlined';
export default function SolarEnquiry(){
 const [config,setConfig]=useState(null),[error,setError]=useState(''),[done,setDone]=useState(''),[saving,setSaving]=useState(false),[values,setValues]=useState({customer_name:'',mobile_number:'',email:'',city:'',state:'',solar_requirement:'Residential',required_kw:'',address:'',note:'',website:'',consent:false});
 useEffect(()=>{let active=true;fetch('/api/enquiry').then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.message);if(active)setConfig(b.data);}).catch(e=>{if(active)setError(e.message||'The enquiry form is unavailable.');});return()=>{active=false;};},[]);
 const change=key=>e=>setValues(v=>({...v,[key]:e.target.value}));
 async function submit(e){e.preventDefault();setSaving(true);setError('');try{const r=await fetch('/api/enquiry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,form_token:config.form_token})});const b=await r.json();if(!r.ok)throw Error(b.message);setDone(b.message);}catch(e){setError(e.message||'Could not submit. Please try again.');}finally{setSaving(false);}}
 const labels={email:'Email address',city:'City',state:'State',solar_requirement:'Property type',required_kw:'Required solar capacity (kW)',address:'Site address',note:'Tell us about your requirement'};
 return <Box sx={{minHeight:'100vh',bgcolor:'#F5F7FB',p:{xs:2,sm:4},display:'grid',placeItems:'center'}}><Paper sx={{width:'100%',maxWidth:900,overflow:'hidden',borderRadius:4}}>
  <Box sx={{p:{xs:3,sm:4},minHeight:180,backgroundImage:'url(/images/solar-dashboard-banner.png)',backgroundPosition:'center',backgroundSize:'cover'}}><Stack direction="row" spacing={1} alignItems="center"><SolarPowerOutlined color="primary"/><Typography fontWeight={800}>{config?.company_name||'Solar enquiry'}</Typography></Stack><Typography variant="h4" component="h1" sx={{mt:2,fontWeight:800,maxWidth:500}}>{config?.title||'Solar enquiry'}</Typography><Typography sx={{mt:1,maxWidth:450}}>{config?.description}</Typography></Box>
  <Box sx={{p:{xs:3,sm:4}}}>{error&&<Alert severity="error" sx={{mb:2}} role="alert">{error}</Alert>}{done?<Alert severity="success" sx={{p:3}}>{done}</Alert>:!config?(!error&&<CircularProgress aria-label="Loading enquiry form"/>):<Box component="form" onSubmit={submit}>
   <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(2,minmax(0,1fr))'},gap:2.5}}>
    <TextField required label="Full name" value={values.customer_name} onChange={change('customer_name')} autoComplete="name" inputProps={{maxLength:120,minLength:2}}/>
    <TextField required label="Mobile number" value={values.mobile_number} onChange={change('mobile_number')} type="tel" autoComplete="tel" inputProps={{maxLength:20}}/>
    {config.fields.map(key=><TextField key={key} label={labels[key]} value={values[key]} onChange={change(key)} select={key==='solar_requirement'} type={key==='email'?'email':key==='required_kw'?'number':'text'} multiline={['note','address'].includes(key)} minRows={key==='note'?3:undefined} sx={{gridColumn:['note','address'].includes(key)?'1 / -1':undefined}} inputProps={{maxLength:key==='note'||key==='address'?1000:120,...(key==='required_kw'?{min:.01,max:100000,step:'any'}:{})}}>{key==='solar_requirement'&&['Residential','Commercial','Industrial'].map(v=><MenuItem key={v} value={v}>{v}</MenuItem>)}</TextField>)}
   </Box>
   <Box aria-hidden="true" sx={{position:'absolute',left:-10000}}><label>Website<input name="website" tabIndex={-1} autoComplete="off" value={values.website} onChange={change('website')}/></label></Box>
   <FormControlLabel sx={{mt:2,alignItems:'flex-start'}} control={<Checkbox checked={values.consent} onChange={e=>setValues(v=>({...v,consent:e.target.checked}))} required/>} label="I agree to be contacted by this company about my solar enquiry."/>
   <Button type="submit" fullWidth variant="contained" size="large" disabled={saving||!values.consent} sx={{mt:2,minHeight:48}}>{saving?'Submitting...':'Send enquiry'}</Button><Typography variant="caption" sx={{mt:2,display:'block'}}>Your details are shared with {config.company_name} to respond to this enquiry.</Typography>
  </Box>}</Box>
 </Paper></Box>;
}

