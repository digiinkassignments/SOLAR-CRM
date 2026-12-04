import {useState} from 'react';
import {Alert,Box,Button,Chip,Stack,Typography} from '@mui/material';
import {ResponsiveContainer,BarChart,Bar,LineChart,Line,PieChart,Pie,Cell,XAxis,YAxis,CartesianGrid,Tooltip,Legend} from 'recharts';
const colors=['#C2410C','#0284C7','#059669','#7C3AED','#D97706','#DB2777'];
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(Number(n)||0);
export function AiAnalysis({data}){
 if(!data.analysis&&!data.analysis_error)return null;
 return <Box sx={{mb:2,p:1.75,border:'1px solid #FED7AA',borderRadius:2,bgcolor:'#FFFAF5'}}>
  <Chip size="small" label={data.analysis?.fallback_used||data.ai_fallback?"AI analysis - Gemini backup model":"AI analysis"} sx={{mb:1,fontSize:10,bgcolor:'#FFF1E8',color:'#9A3412'}}/>
  {data.analysis_error?<Alert severity="info" sx={{fontSize:12}}>{data.analysis_error} Verified data remains available below.</Alert>:<>
   <Typography sx={{fontSize:13,whiteSpace:'pre-wrap'}}>{data.analysis.summary}</Typography>
   {data.analysis.insights?.length>0&&<Box component="ul" sx={{pl:2,mb:0,mt:1}}>{data.analysis.insights.map((s,i)=><Typography component="li" sx={{fontSize:12,mb:.75}} key={i}>{s}</Typography>)}</Box>}
   {data.analysis.next_steps?.length>0&&<Box sx={{mt:1.5,pt:1.5,borderTop:'1px solid #FFEDD5'}}><Typography sx={{fontSize:11,fontWeight:700,mb:.75}}>SUGGESTED NEXT STEPS</Typography>{data.analysis.next_steps.map((s,i)=><Typography key={i} sx={{fontSize:12,mb:.5}}>{s}</Typography>)}</Box>}
  </>}
 </Box>;
}
export function VerifiedChart({rows=[],chart='bar',unit='count',title='Verified CRM data'}){
 const [selected,setSelected]=useState(['bar','line','pie'].includes(chart)?chart:'bar');
 const data=rows.slice(0,40).map(r=>({label:String(r.label??r.period??''),value:Number(r.value??r.amount)||0}));
 const format=v=>unit==='INR'?money(v):Number(v).toLocaleString('en-IN');
 return <Box sx={{mt:1.5,p:1.5,border:'1px solid #E2E8F0',borderRadius:2,bgcolor:'#fff',minWidth:0}}>
  <Typography sx={{fontSize:12,fontWeight:700,mb:1}}>{title}</Typography>
  <Stack direction="row" sx={{gap:.5,mb:1.5,flexWrap:'wrap'}}>{['bar','line','pie','table'].map(type=><Button key={type} size="small" variant={selected===type?'contained':'outlined'} aria-label={`Show ${type} chart`} onClick={()=>setSelected(type)} sx={{minWidth:0,minHeight:'30px !important',px:'10px !important',py:'3px !important',fontSize:'11px !important'}}>{type[0].toUpperCase()+type.slice(1)}</Button>)}</Stack>
  {!data.length?<Typography sx={{fontSize:12,color:'#64748B'}}>No matching records for this period.</Typography>:selected==='table'?<Box component="table" sx={{width:'100%',borderCollapse:'collapse',fontSize:12,'& td,& th':{py:1,borderBottom:'1px solid #E2E8F0',textAlign:'left'},'& td:last-child,& th:last-child':{textAlign:'right'}}}><thead><tr><th>Group</th><th>{unit==='INR'?'Amount':'Count'}</th></tr></thead><tbody>{data.map((r,i)=><tr key={i}><td>{r.label}</td><td>{format(r.value)}</td></tr>)}</tbody></Box>:<Box sx={{height:230,width:'100%'}} aria-label={`${title}, ${selected} chart`} role="img"><ResponsiveContainer width="100%" height="100%">
   {selected==='pie'?<PieChart><Pie data={data} dataKey="value" nameKey="label" cx="50%" cy="45%" innerRadius={42} outerRadius={76} isAnimationActive={false}>{data.map((r,i)=><Cell key={i} fill={colors[i%colors.length]}/>)}</Pie><Tooltip formatter={format}/><Legend wrapperStyle={{fontSize:10}}/></PieChart>:selected==='line'?<LineChart data={data} margin={{top:12,right:12,bottom:28,left:0}}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="label" tick={{fontSize:10}} angle={-20} textAnchor="end"/><YAxis width={52} tick={{fontSize:10}} tickFormatter={n=>Number(n).toLocaleString('en-IN',{notation:'compact'})}/><Tooltip formatter={format}/><Line type="monotone" dataKey="value" name={unit==='INR'?'Amount':'Count'} stroke="#C2410C" strokeWidth={2} dot={{r:3}} isAnimationActive={false}/></LineChart>:<BarChart data={data} margin={{top:12,right:12,bottom:28,left:0}}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="label" tick={{fontSize:10}} angle={-20} textAnchor="end"/><YAxis width={52} tick={{fontSize:10}} tickFormatter={n=>Number(n).toLocaleString('en-IN',{notation:'compact'})}/><Tooltip formatter={format}/><Bar dataKey="value" name={unit==='INR'?'Amount':'Count'} fill="#C2410C" radius={[4,4,0,0]} isAnimationActive={false}/></BarChart>}
  </ResponsiveContainer></Box>}
  <Typography sx={{fontSize:10,color:'#64748B',mt:1}}>Plotted from verified CRM values. {rows.length>=40?'Showing up to 40 groups.':''}</Typography>
 </Box>;
}
export function PerformanceResult({data}){
 const [metric,setMetric]=useState('invoiced');const selected=data.financial[metric];
 return <Stack sx={{gap:1.5}}><Typography sx={{fontSize:14,fontWeight:700}}>{data.text}</Typography><Typography sx={{fontSize:11,color:'#64748B'}}>{data.period.from} to {data.period.to}</Typography>
  <Typography sx={{fontSize:12}}>{data.lead_count} leads | {data.won_leads} stored as Won | {data.conversion_rate}% conversion in selected creation period</Typography><Box sx={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:1}}>{Object.entries(data.financial).map(([k,v])=><Box key={k} sx={{p:1.25,bgcolor:'#F8FAFC',borderRadius:2,border:'1px solid #E2E8F0'}}><Typography sx={{fontSize:10,color:'#64748B'}}>{{invoiced:'Issued invoices',receipts:'Actual collections',accepted_quotations:'Accepted quotes'}[k]}</Typography><Typography sx={{fontSize:17,fontWeight:700}}>{money(v.amount)}</Typography></Box>)}<Box sx={{p:1.25,bgcolor:'#FFF7ED',borderRadius:2,border:'1px solid #FFEDD5'}}><Typography sx={{fontSize:10,color:'#64748B'}}>Current overdue follow-ups</Typography><Typography sx={{fontSize:17,fontWeight:700}}>{data.overdue_followups}</Typography></Box></Box>
  <Stack direction="row" sx={{gap:1,flexWrap:'wrap'}}>{Object.keys(data.financial).map(k=><Button key={k} size="small" variant={metric===k?'contained':'outlined'} onClick={()=>setMetric(k)}>{{invoiced:'Invoices',receipts:'Collections',accepted_quotations:'Quotations'}[k]}</Button>)}</Stack>
  <VerifiedChart key={metric} rows={selected.rows} chart={data.chart} unit="INR" title={selected.label}/>
  <VerifiedChart rows={data.pipeline} chart="bar" title="Lead pipeline (created in selected period)"/>
  <Typography sx={{fontSize:10,color:'#64748B'}}>{data.attribution}</Typography>
 </Stack>;
}
