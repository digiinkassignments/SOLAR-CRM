import {
  Box,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Button,
  Chip,
  Typography,
} from '@mui/material';
export default function SessionTable({ rows, time, onDetails, onRevoke }) {
  return (
    <Box
      sx={{
        display: { xs: 'none', md: 'block' },
        overflowX: 'auto',
        border: '1px solid #E2E8F0',
        borderRadius: 3,
        bgcolor: 'white',
      }}
    >
      <Table
        size="small"
        sx={{
          minWidth: 900,
          '& th': { fontWeight: 800, bgcolor: '#F8FAFC' },
          '& td': { fontSize: '.8rem', verticalAlign: 'top', py: 2 },
        }}
      >
        <TableHead>
          <TableRow>
            {[
              'Device & browser',
              'IP address',
              'Location',
              'Signed in',
              'Last active',
              'Status',
              'Actions',
            ].map((h) => (
              <TableCell key={h}>{h}</TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((s) => (
            <TableRow key={s.id}>
              <TableCell>
                <Typography fontWeight={700} fontSize=".82rem">
                  {s.full_name || s.device}
                </Typography>
                {s.full_name && <div>{s.device}</div>}
                <div>{s.browser}</div>
                {s.current && (
                  <Chip
                    size="small"
                    label="Current session"
                    sx={{ mt: 1, bgcolor: '#FFF7ED', color: '#9A3412' }}
                  />
                )}
              </TableCell>
              <TableCell>{s.ip || 'Not recorded'}</TableCell>
              <TableCell sx={{ maxWidth: 230 }}>
                {s.locality ||
                  (s.location?.status === 'recorded'
                    ? 'Coordinates recorded'
                    : `Not recorded (${s.location?.status || 'unavailable'})`)}
              </TableCell>
              <TableCell>{time(s.signed_in_at)}</TableCell>
              <TableCell>{time(s.last_active_at)}</TableCell>
              <TableCell>
                <Chip
                  size="small"
                  label={s.status}
                  color={s.status === 'Active' ? 'success' : 'default'}
                  variant="outlined"
                />
              </TableCell>
              <TableCell>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button size="small" variant="outlined" onClick={() => onDetails(s)}>
                    Details
                  </Button>
                  {s.can_revoke && (
                    <Button
                      size="small"
                      variant="outlined"
                      color="warning"
                      onClick={() => onRevoke(s)}
                    >
                      Revoke
                    </Button>
                  )}
                </Box>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}
