import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {ThemeProvider} from '@mui/material';
import theme from '../../src/theme/theme';
import {AuthContext} from '../../src/context/AuthContext';
import CreateQuotationModal from '../../src/pages/Quotations/CreateQuotationModal';
export function mount(role=1,type='Residential'){const el=document.createElement('div');document.body.replaceChildren(el);createRoot(el).render(<ThemeProvider theme={theme}><MemoryRouter><AuthContext.Provider value={{user:{role_id:role}}}><CreateQuotationModal open onClose={()=>{}} leadData={{id:6,customer_name:'Test Customer',mobile_number:'9876543210',address:'Test address',city:'Jaipur',state:'Rajasthan',required_kw:5,solar_requirement:type}}/></AuthContext.Provider></MemoryRouter></ThemeProvider>);}
