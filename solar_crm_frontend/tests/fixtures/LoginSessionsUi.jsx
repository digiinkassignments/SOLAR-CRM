import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import theme from '../../src/theme/theme';
import { AuthContext } from '../../src/context/AuthContext';
import LoginSessions from '../../src/pages/Sessions/LoginSessions';
export function mount(role = 1) {
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  createRoot(el).render(
    <ThemeProvider theme={theme}>
      <MemoryRouter>
        <AuthContext.Provider
          value={{
            user: { id: 1, role_id: role },
            logout: () => (window.sessionTestLogout = true),
          }}
        >
          <LoginSessions />
        </AuthContext.Provider>
      </MemoryRouter>
    </ThemeProvider>
  );
}
