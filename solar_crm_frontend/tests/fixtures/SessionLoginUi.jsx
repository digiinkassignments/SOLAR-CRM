import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import theme from '../../src/theme/theme';
import { AuthContext } from '../../src/context/AuthContext';
import Login from '../../src/pages/Auth/Login';
export function mount() {
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  createRoot(el).render(
    <ThemeProvider theme={theme}>
      <MemoryRouter>
        <AuthContext.Provider
          value={{
            user: null,
            token: null,
            login: (user, token) => {
              window.qaSignedIn = { user, token };
            },
          }}
        >
          <Login />
        </AuthContext.Provider>
      </MemoryRouter>
    </ThemeProvider>
  );
}
