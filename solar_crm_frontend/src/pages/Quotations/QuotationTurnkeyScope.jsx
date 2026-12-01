import { useEffect, useState } from 'react';
import { Alert, Stack, Typography } from '@mui/material';

export default function QuotationTurnkeyScope({ capacity, base, discount, total }) {
  const money = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  return <Stack spacing={1} sx={{ p: 2, mb: 2, border: '1px solid #CBD5E1', borderRadius: 2 }}>
    <Typography fontWeight={800}>Turnkey price + BOM scope</Typography>
    <Typography variant="body2">{capacity || '—'} kW turnkey solar system · 1 System · Base {money(base)} · Discount {money(discount)} · Final quotation total {money(total)}</Typography>
    <Alert severity="info">The equipment list defines scope, quantities and makes. It does not add a second charge. Panel total may differ from entered system capacity; both remain visible in BOM review.</Alert>
  </Stack>;
}
