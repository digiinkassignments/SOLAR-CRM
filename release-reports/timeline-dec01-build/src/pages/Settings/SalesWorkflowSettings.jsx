import { useAuth } from "../../context/AuthContext";
import QuotationEquipmentSettings from './QuotationEquipmentSettings';
import QuotationHistoryDialog from "../../components/QuotationHistoryDialog";
import { useEffect, useState } from "react";
import { Alert, Box, Button, MenuItem, Paper, Stack, TextField, Typography } from "@mui/material";
import api from "../../api/axios";
import toast from "react-hot-toast";
export default function SalesWorkflowSettings() {
  const { user } = useAuth();
  const isAdmin = Number(user?.role_id) === 1;
  const [reviewQuote, setReviewQuote] = useState(null);
  const [settings, setSettings] = useState(null), [pending, setPending] = useState([]), [notes, setNotes] = useState({}), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => { Promise.all([api.get("/sales-workflow/settings"), api.get("/quotation-governance/pending")]).then(([a,b]) => { setSettings(a.data.data); setPending(b.data.data); }).catch(() => setError("Sales settings could not be loaded.")); }, []);
  const save = async () => { setBusy(true); try { const r=await api.put("/sales-workflow/settings",settings); toast.success(r.data.message); } catch(e) { toast.error(e.response?.data?.message||"Could not save."); } finally { setBusy(false); } };
  const review = async (row, decision) => { if(!notes[row.id]?.trim()){toast.error("Add a review note first.");return;}setBusy(true);try { const r=await api.post(`/quotation-governance/${row.id}/approval`,{decision,note:notes[row.id],revision_number:row.revision_number});toast.success(r.data.message);setPending(p=>p.filter(q=>q.id!==row.id)); } catch(e){toast.error(e.response?.data?.message||"Review failed.");}finally{setBusy(false);} };
  return <Stack spacing={2}>
    <QuotationEquipmentSettings />
    {error&&<Alert severity="error">{error}</Alert>}
    {!isAdmin&&<Alert severity="info">Your team discount requests are shown below. Company discount limits, scheduling timezone and discount approval remain controlled by your administrator.</Alert>}
    <Paper variant="outlined" sx={{p:3,borderRadius:3}}><Typography variant="h6" fontWeight={800}>Sales workflow & approvals</Typography><Alert severity="info" sx={{my:2}}>New schedules use this company timezone. Changing it reinterprets existing local schedule times; review appointments before changing it. The discount limit applies to new or edited quotations, not historical documents.</Alert>{settings&&<Stack spacing={2}><TextField disabled={!isAdmin} select label="Company scheduling timezone" value={settings.timezone} onChange={e=>setSettings(p=>({...p,timezone:e.target.value}))}>{[...new Set([settings.timezone,"Asia/Kolkata","Asia/Dubai","Asia/Kathmandu","Europe/London","UTC"])].map(v=><MenuItem key={v} value={v}>{v}</MenuItem>)}</TextField><TextField disabled={!isAdmin} type="number" label="Discount allowed without administrator approval (%)" value={settings.discount_limit_pct} onChange={e=>setSettings(p=>({...p,discount_limit_pct:e.target.value}))} slotProps={{htmlInput:{min:0,max:100,step:0.01}}} helperText="Default 0%: every Sales/Manager discount requires approval. Administrators can approve or issue directly."/><Button variant="contained" disabled={busy || !isAdmin} onClick={save} sx={{alignSelf:"flex-start"}}>Save workflow settings</Button></Stack>}</Paper>
    <Paper variant="outlined" sx={{p:3,borderRadius:3}}><Typography fontWeight={800} sx={{mb:2}}>Pending discount approvals</Typography>{!pending.length&&<Typography color="text.secondary">No pending discount approvals.</Typography>}{pending.map(row=><Box key={row.id} sx={{py:2,borderBottom:"1px solid #E2E8F0"}}><Typography fontWeight={700}>{row.quotation_number} - Revision {row.revision_number} - {row.customer_name}</Typography><Typography variant="body2">Discount: Rs {Number(row.discount_amount).toLocaleString("en-IN")} / Base: Rs {(Number(row.base_price)+Number(row.structure_installation_cost)).toLocaleString("en-IN")} / Net: Rs {Number(row.net_payable_amount).toLocaleString("en-IN")}</Typography><TextField fullWidth size="small" label="Approval / rejection reason" value={notes[row.id]||""} onChange={e=>setNotes(p=>({...p,[row.id]:e.target.value}))} sx={{my:1.5}}/><Stack direction="row" spacing={1}><Button onClick={()=>setReviewQuote(row)}>Review details</Button><Button disabled={busy || !isAdmin} variant="contained" onClick={()=>review(row,"approved")}>Approve revision</Button><Button disabled={busy || !isAdmin} color="error" variant="outlined" onClick={()=>review(row,"rejected")}>Reject</Button></Stack></Box>)}</Paper>
    <QuotationHistoryDialog quotation={reviewQuote} onClose={()=>setReviewQuote(null)} />
  </Stack>;
}
