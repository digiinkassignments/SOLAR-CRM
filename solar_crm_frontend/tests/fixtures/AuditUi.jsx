import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import theme from '../../src/theme/theme';
import { AuthContext } from '../../src/context/AuthContext';
import AuditActivity from '../../src/pages/Audit/AuditActivity';
export function mount(role = 1) {
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  createRoot(el).render(
    <ThemeProvider theme={theme}>
      <MemoryRouter>
        <AuthContext.Provider value={{ user: { id: 1, role_id: role } }}>
          <AuditActivity />
        </AuthContext.Provider>
      </MemoryRouter>
    </ThemeProvider>
  );
}
