import React,{useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter,useLocation,useNavigate} from 'react-router-dom';
import {Button,ThemeProvider} from '@mui/material';
import {AuthContext} from '../../src/context/AuthContext';
import theme from '../../src/theme/theme';
import api from '../../src/api/axios';
import WorkspaceLoadingScreen from '../../src/components/WorkspaceLoadingScreen';
function Page(){const {pathname}=useLocation(),go=useNavigate();useEffect(()=>{if(pathname!=='/empty')api.get('/loader-qa'+pathname).catch(()=>{});},[pathname]);return <div><h1>Workspace page</h1><Button onClick={()=>go('/next')}>Next page</Button><Button onClick={()=>go('/failed')}>Failed page</Button><Button onClick={()=>go('/empty')}>Empty page</Button><Button onClick={()=>api.get('/loader-background')}>Background refresh</Button></div>}
export function mount(){const el=document.createElement('div');document.body.replaceChildren(el);createRoot(el).render(<ThemeProvider theme={theme}><AuthContext.Provider value={{token:'fixture',user:{id:1,client_id:7}}}><MemoryRouter initialEntries={['/dashboard']}><WorkspaceLoadingScreen/><Page/></MemoryRouter></AuthContext.Provider></ThemeProvider>);}
