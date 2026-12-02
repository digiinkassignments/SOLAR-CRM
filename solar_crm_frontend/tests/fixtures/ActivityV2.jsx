import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {ThemeProvider,Button,Stack} from '@mui/material';
import theme from '../../src/theme/theme';
import LeadActivityPanel from '../../src/pages/Leads/LeadActivityPanel';
import LeadActionsMenu from '../../src/pages/Leads/LeadActionsMenu';
import LeadActionDialog from '../../src/components/LeadActionDialog';
import ScheduleSurveyModal from '../../src/components/ScheduleSurveyModal';
import LeadDetailDrawer from '../../src/pages/Leads/LeadDetailDrawer';
void LeadDetailDrawer;
const lead={id:7,customer_name:'Activity Test',lead_code:'LD000007',status:'New Lead',next_action:'Call again',next_follow_up_date:'2026-12-04',next_follow_up_time:'11:00',address:'42 Green Road',landmark:'City school'};
function Fixture(){const [anchor,setAnchor]=useState(null),[outcome,setOutcome]=useState(false),[survey,setSurvey]=useState(false),[version,setVersion]=useState(0);return <Stack sx={{gap:2,p:2,maxWidth:900,mx:'auto'}}><Button variant="outlined" onClick={e=>setAnchor(e.currentTarget)}>Actions</Button><Button onClick={()=>setOutcome(true)}>Log outcome</Button><Button onClick={()=>setSurvey(true)}>Reschedule survey</Button><LeadActivityPanel key={version} leadId={7}/><LeadActionsMenu anchorEl={anchor} lead={lead} onClose={()=>setAnchor(null)} statuses={['New Lead','Qualified','Lost','On Hold']} canAssign canSurvey onUpdated={()=>setVersion(v=>v+1)}/><LeadActionDialog open={outcome} lead={lead} onClose={()=>setOutcome(false)}/><ScheduleSurveyModal open={survey} lead={{...lead,next_survey:{status:'scheduled'}}} onClose={()=>setSurvey(false)}/></Stack>}
export function mount(){const el=document.createElement('div');el.id='activity-v2-fixture';document.body.replaceChildren(el);createRoot(el).render(<ThemeProvider theme={theme}><MemoryRouter><Fixture/></MemoryRouter></ThemeProvider>);}
