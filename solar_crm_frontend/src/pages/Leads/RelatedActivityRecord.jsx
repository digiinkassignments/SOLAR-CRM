import { useState } from 'react';
import { Button, Dialog, DialogTitle, DialogContent, DialogActions, Typography, Stack, Alert } from '@mui/material';
import api from '../../api/axios';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useLocation, useNavigate } from 'react-router-dom';

export default function RelatedActivityRecord({ leadId, entry }) {
  const [open, setOpen] = useState(false);
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  let metadata = entry.metadata || {};
  if (typeof metadata === 'string') { try { metadata = JSON.parse(metadata); } catch { metadata = {}; } }
  const prefix = location.pathname.startsWith('/manager') ? '/manager' : '';
  const recordPath = kind => location.pathname.startsWith('/sales') ? `/sales/leads/${leadId}/activity/${entry.id}/${kind}` : `${prefix}/${kind === 'customer' ? 'customers' : 'projects'}/${kind === 'customer' ? metadata.customer_id : entry.related_id}`;
  if(entry.event_type==='Document Uploaded'&&metadata.document_id&&entry.can_view_document!==false)return <><Button variant="outlined" size="small" sx={{mt:1.5}} onClick={async()=>{const tab=window.open('about:blank','_blank');try{const response=await api.get(`/leads/${leadId}/logs/${entry.id}/related`,{params:{document:'1'},responseType:'blob'});const url=URL.createObjectURL(response.data);if(tab)tab.location.href=url;else{const a=document.createElement('a');a.href=url;a.download=metadata.document_name||'document';a.click();}setTimeout(()=>URL.revokeObjectURL(url),60000);}catch{tab?.close();setError('Document unavailable or access denied.');}}}>View document</Button>{error&&<Alert severity="error" sx={{mt:1}}>{error}</Alert>}</>;
  if (!['survey', 'quotation', 'project'].includes(entry.related_type) || !entry.related_id) return null;
  const load = async () => {
    setOpen(true); setError(''); setRecord(null);
    try { const response = await api.get(`/leads/${leadId}/logs/${entry.id}/related`); setRecord(response.data.data); }
    catch (_) { setError('This record is unavailable or you do not have access.'); }
  };
  return <>
    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1.5 }}>
    {entry.event_type === 'Moved to Customers' && metadata.customer_id && <Button variant="outlined" size="small" startIcon={<OpenInNewIcon />} onClick={() => navigate(recordPath('customer'))}>View customer</Button>}
    <Button variant="outlined" size="small" startIcon={<OpenInNewIcon />} sx={{ minHeight: 36, textTransform: 'none' }} onClick={entry.event_type === 'Moved to Customers' ? () => navigate(recordPath('project')) : load}>View {entry.related_type === 'survey' && /complet/i.test(entry.event_type) ? 'report' : entry.related_type}</Button>
    </Stack>
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
      <DialogTitle>{entry.related_type === 'survey' ? 'Site survey report (read-only)' : `Related ${entry.related_type}`}</DialogTitle>
      <DialogContent>
        {error ? <Alert severity="error">{error}</Alert> : !record ? <Typography>Loading record...</Typography> :
          <Stack spacing={1.5}>{Object.entries(record).filter(([label, value]) => !['photos','report_files'].includes(label) && value != null && value !== '' && value !== 'NIL').map(([label, value]) => <Stack key={label}><Typography variant="caption" color="text.secondary">{label.replaceAll('_', ' ')}</Typography><Typography sx={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{String(value)}</Typography></Stack>)}{(record.report_files || []).map(file=><Button key={file.id} variant="outlined" startIcon={<OpenInNewIcon />} onClick={async()=>{try{const response=await api.get(`/leads/${leadId}/logs/${entry.id}/related`,{params:{file_id:file.id},responseType:'blob'});const url=URL.createObjectURL(response.data);const link=document.createElement('a');link.href=url;link.download=file.original_name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}catch{setError('Could not open report evidence.');}}}>{file.original_name}</Button>)}{(() => { let photos=record.photos || []; if(typeof photos==='string'){try{photos=JSON.parse(photos);}catch{photos=[];}} return Array.isArray(photos) && photos.filter(url=>typeof url==='string' && /^\/uploads\//.test(url)).map(url=><a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Survey evidence" style={{maxWidth:'100%',maxHeight:300,borderRadius:8}} /></a>); })()}</Stack>}
      </DialogContent>
      <DialogActions><Button onClick={() => setOpen(false)}>Close</Button></DialogActions>
    </Dialog>
  </>;
}
