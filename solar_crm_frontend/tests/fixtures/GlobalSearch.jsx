import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter,useLocation} from 'react-router-dom';
import {ThemeProvider} from '@mui/material';
import theme from '../../src/theme/theme';
import {AuthContext} from '../../src/context/AuthContext';
import Navbar from '../../src/components/Admin/Navbar';
import SalesNavbar from '../../src/layouts/SalesNavbar';
import EngineerNavbar from '../../src/layouts/EngineerNavbar';
function Fixture({role}){const location=useLocation();const Header=role===3?SalesNavbar:role===4?EngineerNavbar:Navbar;return <><Header sidebarWidth={0}/><div id="search-location" style={{marginTop:100}}>{location.pathname}{location.search}</div></>}
export function mount(role=1){const user={id:1,role_id:role,full_name:'Search Test',role_name:role===1?'Super Admin':role===2?'Manager':role===3?'Sales':'Site Engineer'};localStorage.setItem('user',JSON.stringify(user));const el=document.createElement('div');document.body.replaceChildren(el);createRoot(el).render(<ThemeProvider theme={theme}><AuthContext.Provider value={{user,token:'fixture',logout:()=>{}}}><MemoryRouter initialEntries={['/dashboard']}><Fixture role={role}/></MemoryRouter></AuthContext.Provider></ThemeProvider>);}
