import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,useNavigate} from 'react-router-dom';
import {ThemeProvider,CssBaseline,Box,Button,Typography} from '@mui/material';
import theme from '../../src/theme/theme';
import {AuthContext} from '../../src/context/AuthContext';
import Host from '../../src/components/SolopsAi/Host';
import AiResult from '../../src/components/SolopsAi/Results';
import Launcher from '../../src/components/SolopsAi/Launcher';
const fixtureExpires=Date.now()+60000;
export function Fixture(){const navigate=useNavigate();return <><Box sx={{p:2,display:'flex',justifyContent:'space-between'}}><Typography variant="h6">CRM workspace</Typography><Launcher/></Box><Button onClick={()=>navigate('/tests/fixtures/solops-ai.html?module=customers')}>Navigate customers</Button><Typography sx={{p:2}}>Underlying workspace stays usable.</Typography><Host/>{new URLSearchParams(location.search).has('report')&&<Box sx={{maxWidth:450,p:2}}><AiResult result={{kind:'data',tool:'report_query',data:{query:{dataset:'leads',mode:'records',columns:['id','customer_name']},records:[{id:123,customer_name:'QA report'}]}}}/><AiResult result={{kind:'data',tool:'report_query',data:{records:[]}}}/><AiResult result={{kind:'data',tool:'leads_search',data:{query:{dataset:'leads',mode:'records'},records:[]}}}/></Box>}{new URLSearchParams(location.search).has('results')&&<Box sx={{maxWidth:450,p:2}}><AiResult result={{kind:'chart',type:'funnel',title:'QA verified funnel',data:[{label:'Leads',value:10},{label:'Customers',value:4}]}}/><AiResult result={{kind:'fields',id:'qa',tool:'quotation_draft',expires_ms:fixtureExpires,missing:[{name:'items',label:'Line items',schema:{type:'array',items:{type:'object'}}}]}} onAction={async(_result,type,values)=>{window.qaStructuredAction={type,values};}}/></Box>}</>;}
function AuthFixture(){const [account,setAccount]=useState(1);return <AuthContext.Provider value={{user:{id:account,client_id:account===1?42:43,role_id:Number(new URLSearchParams(location.search).get('role'))||1},token:'qa.token'}}><Button onClick={()=>setAccount(v=>v===1?2:1)}>Switch QA company account</Button><BrowserRouter><Fixture/></BrowserRouter></AuthContext.Provider>;}
createRoot(document.getElementById('root')).render(<ThemeProvider theme={theme}><CssBaseline/><AuthFixture/></ThemeProvider>);
