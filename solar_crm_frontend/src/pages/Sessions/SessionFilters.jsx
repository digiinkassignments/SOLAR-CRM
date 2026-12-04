import { Box, Button, TextField, MenuItem } from '@mui/material';
import { useState } from 'react';
export default function SessionFilters({ value, onChange, options = [], employees }) {
  const [open, setOpen] = useState(false);
  const field = (key, label, items) => (
    <TextField
      key={key}
      size="small"
      select={Boolean(items)}
      type={['from', 'to'].includes(key) ? 'date' : 'text'}
      label={label}
      value={value[key] || ''}
      onChange={(e) => onChange({ ...value, [key]: e.target.value })}
      slotProps={{
        inputLabel: { shrink: true },
        ...(items ? { select: { displayEmpty: true } } : {}),
      }}
    >
      {items && [
        <MenuItem key="all" value="">
          All
        </MenuItem>,
        ...items.map(([id, text]) => (
          <MenuItem key={id} value={id}>
            {text}
          </MenuItem>
        )),
      ]}
    </TextField>
  );
  const unique = (id, label) => [
    ...new Map(
      options.filter((o) => o[id]).map((o) => [o[id], [o[id], o[label] || String(o[id])]])
    ).values(),
  ];
  return (
    <Box sx={{ mt: 2 }}>
      <Button
        variant="outlined"
        onClick={() => setOpen(!open)}
        sx={{ borderColor: '#CBD5E1', color: '#C2410C', textTransform: 'none' }}
      >
        {' '}
        {open ? 'Hide filters' : 'More filters'}{' '}
      </Button>
      {open && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2,minmax(0,1fr))',
              lg: 'repeat(4,minmax(0,1fr))',
            },
            gap: 2,
            mt: 2,
          }}
        >
          {field('from', 'Signed in from')}
          {field('to', 'Signed in through')}
          {field('device', 'Device', [
            ['Desktop', 'Desktop'],
            ['Mobile', 'Mobile'],
            ['Tablet', 'Tablet'],
          ])}
          {field('browser', 'Browser', [
            ['Chrome', 'Chrome'],
            ['Edge', 'Edge'],
            ['Firefox', 'Firefox'],
            ['Safari', 'Safari'],
            ['Opera', 'Opera'],
          ])}
          {field('os', 'Operating system', [
            ['Windows', 'Windows'],
            ['macOS', 'macOS'],
            ['Android', 'Android'],
            ['iOS', 'iOS'],
            ['Linux', 'Linux'],
          ])}
          {field('ip', 'IP address')}
          {field('location', 'Location', [
            ['available', 'Available'],
            ['unavailable', 'Not recorded'],
          ])}
          {employees && field('employee', 'Employee', unique('user_id', 'full_name'))}
          {employees && field('role', 'Role', unique('role_id', 'role_name'))}
          {employees && field('branch', 'Branch', unique('branch_id', 'branch_label'))}
          {field('sort', 'Sort', [
            ['newest', 'Newest sign-ins'],
            ['oldest', 'Oldest sign-ins'],
            ['active', 'Last active'],
          ])}
          {field('limit', 'Rows per page', [
            ['10', '10'],
            ['20', '20'],
            ['50', '50'],
            ['100', '100'],
          ])}
        </Box>
      )}
    </Box>
  );
}
