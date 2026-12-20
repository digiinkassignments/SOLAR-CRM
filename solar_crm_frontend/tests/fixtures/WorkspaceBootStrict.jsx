import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {ThemeProvider} from '@mui/material';
import {AuthContext} from '../../src/context/AuthContext';
import theme from '../../src/theme/theme';
import WorkspaceLoadingScreen from '../../src/components/WorkspaceLoadingScreen';
export function mount(){const el=document.createElement('div');const boot=document.createElement('div');boot.id='workspace-boot';boot.textContent='Static initial workspace';boot.style='position:fixed;inset:0;z-index:10000;background:white';document.body.replaceChildren(boot,el);createRoot(el).render(<StrictMode><ThemeProvider theme={theme}><AuthContext.Provider value={{token:'qa.synthetic',user:{id:1,client_id:7}}}><MemoryRouter initialEntries={['/dashboard']}><WorkspaceLoadingScreen/><button onClick={()=>window.qaWorkspaceClicked=true}>Use committed workspace</button></MemoryRouter></AuthContext.Provider></ThemeProvider></StrictMode>);}
