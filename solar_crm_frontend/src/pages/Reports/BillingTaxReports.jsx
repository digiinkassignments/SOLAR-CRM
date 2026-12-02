import {loadCompanyBranding,companyLogoData,drawCompanyPdfHeader,drawCompanyPdfFooter} from '../../utils/companyDocumentBranding';
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, FormControl, InputLabel, MenuItem, Paper, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Typography } from '@mui/material';
import { DownloadOutlined, ReceiptLongOutlined, RefreshOutlined } from '@mui/icons-material';
import api from '../../api/axios';
const currency = value => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2}).format(Number(value)||0);
function periodDates(period) {
  const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());
  const end = new Date(today+'T12:00:00Z'), start = new Date(end);
  const y=end.getUTCFullYear(),m=end.getUTCMonth();
  if (['today','7d','30d'].includes(period)) start.setUTCDate(end.getUTCDate()-({'today':1,'7d':7,'30d':30}[period]-1));
  else if (['month','this_month'].includes(period)) start.setUTCDate(1);
  else if (['quarter','this_quarter'].includes(period)) {start.setUTCMonth(Math.floor(m/3)*3,1);}
  else if (['year','this_year'].includes(period)) start.setUTCMonth(0,1);
  else if (period === 'financial_year') start.setUTCFullYear(m>=3?y:y-1,3,1);
  else if (period === 'last_month') { start.setUTCMonth(m-1,1);end.setUTCDate(0); }
  else return {from:'',to:''};
  return {from:start.toISOString().slice(0,10),to:end.toISOString().slice(0,10)};
}
const headers=['Document','Number','Customer','Customer type','Date','Month','Issuing user','User source','Without GST (INR)','GST (INR)','With GST / final (INR)'];
const cells=r=>[r.document_kind,r.document_number,r.customer_name,r.customer_type,r.document_date,r.month,r.issuing_user,r.user_basis,r.amount_without_gst,r.gst_amount,r.amount_with_gst];
const saveBlob=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
export default function BillingTaxReports({period='all',compact=false}) {
  const [view,setView]=useState('revenue'),[dates,setDates]=useState(()=>periodDates(period)),[page,setPage]=useState(0);
  const [data,setData]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[exporting,setExporting]=useState(''),[refresh,setRefresh]=useState(0);
  const sequence=useRef(0);
  useEffect(()=>{setDates(periodDates(period));setPage(0);},[period]);
  useEffect(()=>{const request=++sequence.current;setLoading(true);setError('');api.get('/reports/billing-tax',{params:{view,...dates,offset:page*25,limit:25}}).then(r=>{if(request===sequence.current)setData(r.data.data);}).catch(e=>{if(request===sequence.current){setError(e.response?.data?.message||'Could not load billing tax report.');setData(null);}}).finally(()=>{if(request===sequence.current)setLoading(false);});return()=>{sequence.current++;};},[view,dates,page,refresh]);
  const exportReport=async format=>{
    setExporting(format);setError('');
    try {
      const params={view,...dates};
      if(format==='csv') {const r=await api.get('/reports/billing-tax/export',{params,responseType:'blob'});saveBlob(r.data,`Solar_${view}_${dates.from||'all'}_${dates.to||'all'}.csv`);return;}
      const response=await api.get('/reports/billing-tax',{params:{...params,download:'1'}}),report=response.data.data,rows=report.rows.map(cells);
      const summary=[['Report',view],['From',dates.from||'All time'],['To',dates.to||'All time'],['Currency','INR'],['Without GST',report.summary.amount_without_gst],['GST',report.summary.gst_amount],['With GST / final',report.summary.amount_with_gst],['Documents',report.count],...report.definitions.map((s,i)=>[`Definition ${i+1}`,s])];
      if(format==='xlsx') {
        const XLSX=await import('xlsx'),book=XLSX.utils.book_new();
        const sheet=XLSX.utils.aoa_to_sheet([headers,...rows]);sheet['!cols']=headers.map((_,i)=>({wch:i===2||i===6?28:20}));
        XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(summary),'Summary');XLSX.utils.book_append_sheet(book,sheet,'Documents');
        // aoa_to_sheet preserves text values as text; never set formula properties from user content.
        XLSX.writeFile(book,`Solar_${view}_billing.xlsx`);
      } else {
        const {jsPDF}=await import('jspdf'),pdf=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
        const company=await loadCompanyBranding(),logoSrc=await companyLogoData(company);
        const title=view==='gst'?'Commercial GST summary':view==='non-gst'?'Non-GST documents':'Invoice revenue: with and without GST';
        const pageTitle=()=>{let top=drawCompanyPdfHeader(pdf,company,{logoSrc,x:12,y:10,width:270,compact:true})+5;pdf.setFont('helvetica','bold');pdf.setFontSize(13);pdf.text(title,12,top);pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.text(`Period: ${dates.from||'All time'} to ${dates.to||'All time'} | INR | Asia/Kolkata`,12,top+6);return top+15;};
        let y=pageTitle();summary.slice(3).forEach(([k,v])=>{const lines=pdf.splitTextToSize(`${k}: ${v}`,270);if(y+lines.length*5>185){pdf.addPage();y=pageTitle();}pdf.text(lines,12,y);y+=lines.length*5+3;});
        pdf.addPage();y=pageTitle();
        const widths=[22,36,35,25,22,28,30,30,30], labels=['Document','Number','Customer','Type','Date','Issuer','Without GST','GST','With GST'];
        const draw=(values,heading=false)=>{const wrapped=values.map((v,i)=>pdf.splitTextToSize(String(v??''),widths[i]-3)),height=Math.max(...wrapped.map(a=>a.length))*4+4;if(y+height>185){pdf.addPage();y=pageTitle();draw(labels,true);}let x=12;pdf.setFontSize(8);pdf.setFont('helvetica',heading?'bold':'normal');if(heading){pdf.setFillColor(235,240,248);pdf.rect(12,y-3,278,height,'F');}wrapped.forEach((lines,i)=>{pdf.text(lines,x+1,y+1);x+=widths[i];});y+=height;};
        draw(labels,true);report.rows.forEach(r=>draw([r.document_kind,r.document_number,r.customer_name,r.customer_type,r.document_date,r.issuing_user,Number(r.amount_without_gst).toLocaleString('en-IN'),Number(r.gst_amount).toLocaleString('en-IN'),Number(r.amount_with_gst).toLocaleString('en-IN')]));
        for(let i=1;i<=pdf.getNumberOfPages();i++){pdf.setPage(i);drawCompanyPdfFooter(pdf,company,{page:i,total:pdf.getNumberOfPages(),x:12});}
        pdf.save(`Solar_${view}_billing.pdf`);
      }
    } catch(e) {setError(e.response?.data?.message||'Export failed. Try a smaller date range or download CSV.');}
    finally {setExporting('');}
  };
  const summary=data?.summary;
  if(compact) return <Paper variant="outlined" sx={{p:2,mb:2.5,borderRadius:3,borderColor:'#DDE5EF'}}>
    <Box sx={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:1,mb:1}}><Typography sx={{fontWeight:700}}>Invoice revenue — with / without GST</Typography><Button size="small" onClick={()=>setRefresh(v=>v+1)} disabled={loading}>Refresh</Button></Box>
    <Typography variant="body2" sx={{color:'text.secondary',mb:1.5}}>All time · permitted issued invoices, less credit notes. Quotations and opening balances excluded.</Typography>
    {error&&<Alert severity="error">{error}</Alert>}
    {loading&&<CircularProgress size={20}/>}
    {data&&!loading&&<Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(3,1fr)'},gap:1.5}}>{[['Without GST',summary.amount_without_gst],['GST amount',summary.gst_amount],['With GST / final',summary.amount_with_gst]].map(([label,value])=><Box key={label} sx={{p:1.5,bgcolor:'#F5F8FC',borderRadius:2}}><Typography variant="body2" sx={{color:'text.secondary'}}>{label}</Typography><Typography sx={{fontWeight:700,fontSize:'1.15rem',mt:0.5}}>{currency(value)}</Typography></Box>)}</Box>}
    {summary?.tax_unknown>0&&<Alert severity="warning" sx={{mt:1}}>Legacy credit-note GST splits need review. Open Financials for details.</Alert>}
  </Paper>;
  return <Paper variant="outlined" sx={{minWidth:0,maxWidth:'100%',p:{xs:2,md:2.5},mb:3,borderRadius:3,borderColor:'#DDE5EF'}}>
    <Box sx={{display:"flex",flexWrap:"wrap",gap:1.5,alignItems:"center",mb:1.5}}><Box sx={{display:"flex",gap:1,alignItems:"center",flex:"1 1 220px"}}><ReceiptLongOutlined color="primary"/><Typography variant="h6" sx={{fontWeight:700,fontSize:{xs:"1.1rem",sm:"1.25rem"}}}>GST & invoice revenue</Typography></Box><Chip size="small" label="Saved document values" variant="outlined"/></Box>
    <Typography variant="body2" color="text.secondary" sx={{mb:2}}>Compare issued invoice revenue with and without GST. Quotations and opening balances are excluded from revenue; credit notes appear as negative values.</Typography>
    <Stack direction="row" useFlexGap sx={{mb:2,flexWrap:"wrap",gap:1.5}}>
      <FormControl size="small" sx={{minWidth:230,width:{xs:"100%",sm:260}}}><InputLabel id="billing-view">Report</InputLabel><Select labelId="billing-view" label="Report" value={view} onChange={e=>{setView(e.target.value);setPage(0);}}><MenuItem value="revenue">Revenue — with / without GST</MenuItem><MenuItem value="gst">Commercial GST summary</MenuItem>{data?.permissions?.non_gst&&<MenuItem value="non-gst">Non-GST documents</MenuItem>}</Select></FormControl>
      {['from','to'].map(key=><TextField key={key} size="small" sx={{width:{xs:"100%",sm:180}}} type="date" label={key==='from'?'From date':'To date'} value={dates[key]} slotProps={{inputLabel:{shrink:true}}} onChange={e=>{setDates(v=>({...v,[key]:e.target.value}));setPage(0);}}/>)}
      <Button startIcon={<RefreshOutlined/>} onClick={()=>setRefresh(v=>v+1)} disabled={loading}>Refresh</Button>
    </Stack>
    {error&&<Alert severity="error" sx={{mb:2}}>{error}</Alert>}
    {loading&&<Stack direction="row" sx={{my:2,alignItems:"center",gap:1}}><CircularProgress size={18}/><Typography>Loading report…</Typography></Stack>}
    {data&&!loading&&<>
      <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(3,1fr)'},gap:1.5,mb:2}}>{[['Without GST',summary.amount_without_gst],['GST amount',summary.gst_amount],['With GST / final value',summary.amount_with_gst]].map(([label,value])=><Box key={label} sx={{p:2,bgcolor:label==='GST amount'?'#EEF2FF':'#F5F8FC',borderRadius:2}}><Typography variant="body2" color="text.secondary">{label}</Typography><Typography variant="h6" sx={{fontWeight:700}}>{currency(value)}</Typography></Box>)}</Box>
      <Box sx={{display:"flex",flexWrap:"wrap",gap:1,mb:2}}>{data.groups.map(group=><Box key={group.gst_applicable} sx={{border:"1px solid #E2E8F0",borderRadius:2,p:1.25,flex:"1 1 240px"}}><Typography variant="body2" sx={{fontWeight:600}}>{group.gst_applicable?"GST documents":"Non-GST documents"}: {group.count}</Typography><Typography variant="body2" sx={{mt:0.5,color:"text.secondary"}}>Final {currency(group.amount_with_gst)} · tax {currency(group.gst_amount)}</Typography></Box>)}</Box>
      {summary.tax_unknown>0&&<Alert severity="warning" sx={{mb:2}}>{summary.tax_unknown} legacy credit notes have no saved tax split. Their GST adjustment needs review.</Alert>}
      <Stack direction="row" useFlexGap sx={{mb:2,flexWrap:"wrap",gap:1}}>{['csv','xlsx','pdf'].map(format=><Button key={format} variant="outlined" sx={{minHeight:44}} startIcon={exporting===format?<CircularProgress size={16}/>:<DownloadOutlined/>} disabled={!!exporting||!data.count} onClick={()=>exportReport(format)}>Download {format.toUpperCase()}</Button>)}</Stack>
      <Typography variant="caption" sx={{display:"block",mb:1,color:"text.secondary"}}>CSV includes the full selection. Excel/PDF support up to 10,000 documents; use date filters for larger reports.</Typography><Typography variant="caption" sx={{display:{xs:"block",md:"none"},mb:1,color:"text.secondary"}}>Swipe the table to view dates, issuer and tax amounts.</Typography><TableContainer><Table size="small" aria-label="Billing tax documents"><TableHead><TableRow>{['Document / number','Customer / type','Date / month','Issuing user','Without GST','GST','With GST / final'].map(h=><TableCell key={h} sx={{fontWeight:700,whiteSpace:'nowrap'}}>{h}</TableCell>)}</TableRow></TableHead><TableBody>{data.rows.map(r=><TableRow key={`${r.document_kind}-${r.document_id}`}><TableCell>{r.document_number}<Typography variant="caption" sx={{display:"block",color:"text.secondary",mt:0.5}}>{r.document_title}</Typography></TableCell><TableCell>{r.customer_name}<Typography variant="caption" sx={{display:"block",color:"text.secondary",mt:0.5}}>{r.customer_type}</Typography></TableCell><TableCell sx={{whiteSpace:'nowrap'}}>{r.document_date}<Typography variant="caption" sx={{display:"block",mt:0.5}}>{r.month}</Typography></TableCell><TableCell>{r.issuing_user}<Typography variant="caption" sx={{display:"block",color:"text.secondary",mt:0.5}}>{r.user_basis}</Typography></TableCell>{['amount_without_gst','gst_amount','amount_with_gst'].map(k=><TableCell key={k} align="right" sx={{whiteSpace:'nowrap'}}>{currency(r[k])}</TableCell>)}</TableRow>)}{!data.rows.length&&<TableRow><TableCell colSpan={7}>No issued documents match these filters.</TableCell></TableRow>}</TableBody></Table></TableContainer>
      <TablePagination component="div" count={data.count} page={page} rowsPerPage={25} rowsPerPageOptions={[25]} onPageChange={(_,next)=>setPage(next)}/>
      <Typography variant="caption" color="text.secondary" sx={{display:"block",mt:0.5}}>{view==='non-gst'?'Includes quotations, invoices and credit notes; the combined document value is not revenue.':view==='gst'?'Commercial Tax Invoices and related credit notes only. Industrial and unspecified legacy records are excluded.':'With GST = final value. Without GST = final value minus saved GST. Mixed selections show both.'} Non-GST tax always shows {"\u20B9"}0.00.</Typography>
    </>}
  </Paper>;
}

