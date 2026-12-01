import {useEffect,useState} from 'react';
import {useParams,Link} from 'react-router-dom';
import {Alert,Button,Paper,Stack,Typography} from '@mui/material';
import api from '../../api/axios';
export default function LeadRelatedPage(){
 const {leadId,entryId,kind}=useParams();const [record,setRecord]=useState(null);const [error,setError]=useState('');
 useEffect(()=>{let active=true;setRecord(null);setError('');api.get(`/leads/${leadId}/logs/${entryId}/related`,{params:{view:kind}}).then(r=>{if(active)setRecord(r.data.data);}).catch(()=>{if(active)setError('Record unavailable or access denied.');});return()=>{active=false;};},[leadId,entryId,kind]);
 return <Paper sx={{p:3,m:2}}><Stack spacing={2}><Typography variant="h5">{kind==='customer'?'Customer':'Project'} details</Typography><Button component={Link} to="/sales/leads" variant="outlined">Back to leads</Button>{error?<Alert severity="error">{error}</Alert>:!record?<Typography>Loading...</Typography>:Object.entries(record).filter(([,v])=>v!=null&&v!=='').map(([k,v])=><Typography key={k}><strong>{k.replaceAll('_',' ')}:</strong> {String(v)}</Typography>)}</Stack></Paper>;
}
