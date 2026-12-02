import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {ThemeProvider} from '@mui/material';
import {AuthContext} from '../../src/context/AuthContext';
import theme from '../../src/theme/theme';
import Dashboard from '../../src/pages/Dashboard/Dashboard';
export function mount(){const el=document.createElement('div');document.body.replaceChildren(el);createRoot(el).render(<ThemeProvider theme={theme}><MemoryRouter><AuthContext.Provider value={{user:{id:1,role_id:1,full_name:'Aditya Sethi'}}}><Dashboard/></AuthContext.Provider></MemoryRouter></ThemeProvider>);}
