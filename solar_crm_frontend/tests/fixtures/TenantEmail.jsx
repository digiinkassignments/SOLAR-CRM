import React from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, Box } from '@mui/material';
import { AuthContext } from '../../src/context/AuthContext';
import theme from '../../src/theme/theme';
import TenantEmailSettings from '../../src/pages/Settings/TenantEmailSettings';
createRoot(document.getElementById('root')).render(<ThemeProvider theme={theme}><AuthContext.Provider value={{
    user: {
      role_id: 1,
      email: 'admin@client.test'
    }
  }}><Box sx={{
      p: 2,
      maxWidth: 1100,
      mx: 'auto'
    }}><TenantEmailSettings companyName="Client Solar" /></Box></AuthContext.Provider></ThemeProvider>);
