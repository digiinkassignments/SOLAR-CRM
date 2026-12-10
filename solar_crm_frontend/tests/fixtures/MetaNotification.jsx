import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter,useLocation} from 'react-router-dom';
import {ThemeProvider} from '@mui/material';
import theme from '../../src/theme/theme';
import {AuthContext} from '../../src/context/AuthContext';
import ReminderInbox from '../../src/components/ReminderInbox';
function Fixture(){const location=useLocation();return <><ReminderInbox/><div id="route">{location.pathname}{location.search}</div></>;}
export function mount(){createRoot(document.getElementById('root')).render(<ThemeProvider theme={theme}><AuthContext.Provider value={{user:{role_id:1}}}><MemoryRouter><Fixture/></MemoryRouter></AuthContext.Provider></ThemeProvider>);}
