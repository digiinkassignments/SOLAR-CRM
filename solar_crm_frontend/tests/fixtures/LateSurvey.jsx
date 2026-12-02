import React from 'react';
import {createRoot} from 'react-dom/client';
import {ThemeProvider} from '@mui/material';
import theme from '../../src/theme/theme';
import LeadActionsMenu from '../../src/pages/Leads/LeadActionsMenu';
export function mount(status, surveyStatus) { const anchor=document.createElement('button');anchor.textContent='Actions';document.body.replaceChildren(anchor);const host=document.createElement('div');document.body.append(host);createRoot(host).render(<ThemeProvider theme={theme}><LeadActionsMenu anchorEl={anchor} lead={{id:1,status,latest_survey:surveyStatus?{id:2,status:surveyStatus}:null,next_survey:surveyStatus==='scheduled'?{id:2,status:'scheduled'}:null}} onClose={()=>{}} onSurvey={()=>{document.body.dataset.action='survey'}} onProfile={()=>{document.body.dataset.action='profile'}} canSurvey statuses={['Won']} /></ThemeProvider>); }
