import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider, Stack, Button } from '@mui/material';
import theme from '../../src/theme/theme';
import StockInModal from '../../src/pages/Stock/components/StockInModal';
import StockOutModal from '../../src/pages/Stock/components/StockOutModal';
import StockTransactionDialog from '../../src/pages/Stock/components/StockTransactionDialog';
import CustomerDeleteDialog from '../../src/pages/Customers/CustomerDeleteDialog';
const item = {
  id: 1,
  name: 'Solar Panel',
  item_code: 'SP-001',
  unit: 'Piece',
  current_stock: 100,
  unit_price: 1000
};
const txn = {
  id: 1,
  item_id: 1,
  item_name: 'Solar Panel',
  item_code: 'SP-001',
  quantity: 10,
  transaction_type: 'IN',
  unit_price: 1000,
  reference_type: 'PURCHASE',
  created_at: '2026-12-09T10:00:00Z',
  transaction_number: 'TXN-20261209-1001',
  created_by_name: 'Finance',
  edit_version: 1,
  quantity_before: 90,
  quantity_after: 100
};
function Fixture() {
  const [open, setOpen] = useState('');
  return <Stack sx={{
    p: 2,
    gap: 2
  }}>{['Stock IN', 'Stock OUT', 'Edit transaction', 'Details', 'Delete customer'].map(label => <Button key={label} variant="outlined" onClick={() => setOpen(label)}>{label}</Button>)}{open === 'Stock IN' && <StockInModal open items={[item]} preSelectedItem={item} onClose={() => setOpen('')} onSuccess={() => setOpen('')} />}{open === 'Stock OUT' && <StockOutModal open items={[item]} preSelectedItem={item} onClose={() => setOpen('')} onSuccess={() => setOpen('')} />}{['Edit transaction', 'Details'].includes(open) && <StockTransactionDialog transaction={{
      ...txn,
      startEditing: open === 'Edit transaction'
    }} canEdit onClose={() => setOpen('')} onSaved={() => setOpen('')} />}{open === 'Delete customer' && <CustomerDeleteDialog customer={{
      id: 1,
      customer_name: 'Anil Bhandari'
    }} onClose={() => setOpen('')} onDeleted={() => setOpen('')} />}</Stack>;
}
export function mount() {
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  createRoot(el).render(<ThemeProvider theme={theme}><MemoryRouter><Fixture /></MemoryRouter></ThemeProvider>);
}
