import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider, Box } from '@mui/material';
import theme from '../../src/theme/theme';
import { AuthContext } from '../../src/context/AuthContext';
import MetaLeadAdsSettings from '../../src/pages/Settings/MetaLeadAdsSettings';
export function mount() {
  createRoot(document.getElementById('root')).render(<MemoryRouter><AuthContext.Provider value={{
      user: {
        role_id: 1
      }
    }}><ThemeProvider theme={theme}><Box sx={{
          p: 2,
          maxWidth: 1200,
          mx: 'auto'
        }}><MetaLeadAdsSettings /></Box></ThemeProvider></AuthContext.Provider></MemoryRouter>);
}
