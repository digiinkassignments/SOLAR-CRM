import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import theme from '../../src/theme/theme';
import { AuthContext } from '../../src/context/AuthContext';
import CalendarWorkspace from '../../src/pages/Calendar/CalendarWorkspace';
import AppRoutes from '../../src/routes/AppRoutes';
const names = {
  1: 'Super Admin',
  2: 'Manager',
  3: 'Sales Executive',
  4: 'Site Engineer',
  7: 'Finance',
  8: 'Application Manager',
};
const auth = (role) => ({
  user: {
    id: 1,
    role_id: role,
    role_name: names[role],
    full_name: 'Calendar QA',
    is_password_changed: 1,
  },
  token: 'fixture',
  hasPermission: () => true,
  logout: () => {},
  loading: false,
});
function Fixture({ compact }) {
  const loc = useLocation();
  return (
    <>
      <CalendarWorkspace compact={compact} />
      <div data-testid="calendar-route">
        {loc.pathname}
        {loc.search}
      </div>
    </>
  );
}
export function mount({ compact = false, role = 1 } = {}) {
  sessionStorage.setItem(
    'crm-calendar-selection:1',
    JSON.stringify({ date: '2026-12-05', view: 'day', employee: '1' })
  );
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  createRoot(el).render(
    <ThemeProvider theme={theme}>
      <AuthContext.Provider value={auth(role)}>
        <MemoryRouter
          initialEntries={[compact ? '/dashboard' : '/calendar?date=2026-12-05&view=day']}
        >
          <Fixture compact={compact} />
        </MemoryRouter>
      </AuthContext.Provider>
    </ThemeProvider>
  );
}
export function mountRoute(role) {
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  history.replaceState({}, '', '/calendar?date=2026-12-05&view=day');
  createRoot(el).render(
    <ThemeProvider theme={theme}>
      <AuthContext.Provider value={auth(role)}>
        <AppRoutes />
      </AuthContext.Provider>
    </ThemeProvider>
  );
}
