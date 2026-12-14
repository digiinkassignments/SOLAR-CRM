import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, FormControlLabel, MenuItem, Paper, Stack, Switch, TextField, Typography } from '@mui/material';
import EmailOutlined from '@mui/icons-material/EmailOutlined';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
const empty = {
  host: '',
  port: 587,
  encryption: 'TLS',
  username: '',
  from_email: '',
  from_name: '',
  reply_to: ''
};
const when = v => v ? new Date(v).toLocaleString('en-IN', {
  timeZone: 'Asia/Kolkata'
}) : 'Not yet';
const errors = {
  SMTP_AUTH_FAILED: 'SMTP sign-in failed. Check your username and app password.',
  SMTP_NOT_CONFIGURED: 'Configure this company mailbox before sending business emails.',
  SMTP_DELIVERY_UNCERTAIN: 'Delivery is uncertain. Check the mailbox before retrying.',
  SMTP_PRIVATE_HOST: 'Use a public SMTP provider hostname.',
  SMTP_REJECTED: 'Provider rejected the sender or recipient.',
  SMTP_CONNECTION_FAILED: 'Check the SMTP host, port and encryption.',
  SMTP_HOST_UNAVAILABLE: 'The SMTP hostname could not be reached.'
};
export default function TenantEmailSettings({
  companyName = ''
}) {
  const {
      user
    } = useAuth(),
    [data, setData] = useState(null),
    [draft, setDraft] = useState(empty),
    [password, setPassword] = useState(''),
    [enabled, setEnabled] = useState(true),
    [to, setTo] = useState(user?.email || ''),
    [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const reset = next => {
    setData(next);
    setDraft({
      ...empty,
      ...next.config,
      from_name: next.config.from_name || companyName
    });
    setEnabled(next.version === 'new' ? true : next.enabled);
    setPassword('');
  };
  const load = async () => {
    const r = await api.get('/settings/smtp');
    reset(r.data.data);
  };
  useEffect(() => {
    if (Number(user?.role_id) === 1) load().catch(e => setError(e.response?.data?.message || 'Company email settings could not load.'));
  }, []);
  const action = async (key, fn) => {
    if (busy) return;
    setBusy(key);
    setError('');
    setNotice('');
    try {
      await fn();
    } catch (e) {
      setError(e.response?.data?.message || 'Email request could not complete. Please retry.');
    } finally {
      setBusy('');
    }
  };
  if (Number(user?.role_id) !== 1) return <Alert severity="info">Your company Super Admin manages the sending mailbox.</Alert>;
  if (!data) return <Box>{error ? <Alert severity="error" action={<Button onClick={() => action('load', load)}>Retry</Button>}>{error}</Alert> : <CircularProgress size={24} />}</Box>;
  const baseline = {
    ...empty,
    ...data.config,
    from_name: data.config.from_name || companyName
  };
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline) || !!password || enabled !== (data.version === 'new' ? true : data.enabled);
  const field = (key, label, props = {}) => <TextField fullWidth size="small" label={label} value={draft[key] ?? ''} onChange={e => setDraft(p => ({
    ...p,
    [key]: e.target.value
  }))} disabled={!!busy} {...props} />;
  return <Stack sx={{
    gap: 2.5,
    minWidth: 0
  }}>
 <Paper variant="outlined" sx={{
      p: {
        xs: 2,
        md: 3
      },
      borderRadius: 3,
      borderColor: '#E2E8F0'
    }}>
 <Stack direction="row" sx={{
        gap: 1.5,
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        mb: 2
      }}><Stack direction="row" sx={{
          gap: 1.5,
          alignItems: 'center'
        }}><Box sx={{
            p: 1,
            bgcolor: '#FFF2E8',
            color: '#C2410C',
            borderRadius: 2,
            display: 'flex'
          }}><EmailOutlined /></Box><Box><Typography fontWeight={800} fontSize={18}>Your company email</Typography><Typography variant="body2" color="text.secondary">Send business emails from your own mailbox.</Typography></Box></Stack><Chip size="small" color={data.last_error ? 'error' : data.enabled && data.verified_at ? 'success' : 'default'} label={data.version === 'new' ? 'Not configured' : !data.enabled ? 'Paused' : data.last_error ? 'Needs attention' : data.verified_at ? 'Connection verified' : 'Ready to test'} /></Stack>
 <Alert severity="info" sx={{
        mb: 2.5
      }}>Quotations, invoices, customer welcome emails, greetings, staff invitations, calendar and follow-up emails use this company connection. Platform OTP, security and subscription emails continue from SolOps.</Alert>
 {error && <Alert severity="error" sx={{
        mb: 2
      }}>{error}</Alert>}{notice && <Alert severity="success" sx={{
        mb: 2
      }}>{notice}</Alert>}
 <Typography fontWeight={800} sx={{
        mb: 1.5
      }}>1. Sender details</Typography>
 <Box sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          sm: '1fr 1fr'
        },
        gap: 2,
        mb: 3
      }}>{field('from_name', 'Sender name', {
          helperText: 'Your company name, as customers should see it.'
        })}{field('from_email', 'Sender email', {
          type: 'email',
          helperText: 'A mailbox or sender address authorised by your SMTP provider.'
        })}{field('reply_to', 'Reply-to email', {
          type: 'email',
          helperText: 'Leave blank to send replies to the sender email.'
        })}</Box>
 <Typography fontWeight={800} sx={{
        mb: 1.5
      }}>2. Connect your mailbox</Typography>
 <Box sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          sm: '1fr 1fr'
        },
        gap: 2
      }}>{field('host', 'SMTP hostname', {
          placeholder: 'smtp.your-provider.com'
        })}{field('port', 'SMTP port', {
          type: 'number',
          helperText: 'Usually 587 for TLS or 465 for SSL.'
        })}{field('username', 'SMTP username', {
          autoComplete: 'off'
        })}<TextField fullWidth size="small" type="password" label="SMTP password / app password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} disabled={!!busy} helperText={data.has_password ? 'Saved encrypted. Leave blank to keep the existing password.' : 'Use the SMTP credential supplied by your mail provider.'} />{field('encryption', 'Connection security', {
          select: true,
          children: [<MenuItem key="TLS" value="TLS">TLS / STARTTLS</MenuItem>, <MenuItem key="SSL" value="SSL">SSL</MenuItem>]
        })}</Box>
 <FormControlLabel sx={{
        mt: 2
      }} control={<Switch checked={enabled} disabled={!!busy} onChange={e => setEnabled(e.target.checked)} />} label="Enable company business emails" />
 <Typography variant="body2" color="text.secondary" sx={{
        mb: 2
      }}>Business emails will not fall back to the Digiink mailbox if this connection is missing or fails. Enabling can resume pending automated emails.</Typography>
 <Stack direction="row" useFlexGap sx={{
        gap: 1,
        flexWrap: 'wrap'
      }}><Button variant="contained" disabled={!!busy} onClick={() => action('save', async () => {
          const r = await api.put('/settings/smtp', {
            version: data.version,
            config: draft,
            password,
            enabled
          });
          reset(r.data.data);
          setNotice(r.data.message);
        })}>{busy === 'save' ? 'Saving...' : 'Save email settings'}</Button><Button variant="outlined" disabled={!!busy || dirty || data.version === 'new'} onClick={() => action('verify', async () => {
          const r = await api.post('/settings/smtp/verify', {});
          setData(r.data.data);
          setNotice(r.data.message);
        })}>Check connection</Button></Stack>
 {dirty && <Typography variant="caption" color="text.secondary" sx={{
        display: 'block',
        mt: 1
      }}>Save your changes before checking the connection or sending a test.</Typography>}
 <Typography variant="caption" color="text.secondary" sx={{
        display: 'block',
        mt: 2
      }}>Last connection check: {when(data.verified_at)} | Last delivery attempt: {when(data.last_attempt_at)}</Typography>
 {data.last_error && <Alert severity="warning" sx={{
        mt: 2
      }}>{errors[data.last_error] || 'A recent email attempt failed. Check provider access and the delivery history below.'}</Alert>}
 </Paper>
 <Paper variant="outlined" sx={{
      p: {
        xs: 2,
        md: 3
      },
      borderRadius: 3,
      borderColor: '#E2E8F0'
    }}><Typography fontWeight={800} sx={{
        mb: .5
      }}>3. Send a test email</Typography><Typography variant="body2" color="text.secondary" sx={{
        mb: 2
      }}>Check that the email arrives with your company sender. SMTP acceptance does not guarantee inbox placement.</Typography><Stack direction={{
        xs: 'column',
        sm: 'row'
      }} sx={{
        gap: 1.5,
        alignItems: {
          sm: 'flex-start'
        }
      }}><TextField fullWidth size="small" label="Test recipient email" type="email" value={to} onChange={e => setTo(e.target.value)} disabled={!!busy} /><Button sx={{
          whiteSpace: 'nowrap',
          minWidth: 150
        }} variant="outlined" disabled={!!busy || dirty || !enabled || data.version === 'new' || !to} onClick={() => action('test', async () => {
          const r = await api.post('/settings/smtp/test', {
            to
          });
          setData(r.data.data);
          setNotice(r.data.message);
        })}>{busy === 'test' ? 'Sending...' : 'Send test email'}</Button></Stack></Paper>
 <Paper variant="outlined" sx={{
      p: {
        xs: 2,
        md: 3
      },
      borderRadius: 3,
      borderColor: '#E2E8F0'
    }}><Stack direction="row" sx={{
        justifyContent: 'space-between',
        alignItems: 'center',
        mb: 2
      }}><Typography fontWeight={800}>Recent email delivery</Typography><Button size="small" disabled={!!busy || dirty} onClick={() => action('refresh', load)}>Refresh</Button></Stack><Box sx={{
        mb: 2
      }}><Typography variant="body2" color="text.secondary" sx={{
          mb: 1
        }}>After fixing your connection, resume automated jobs with definite SMTP failures. Accepted and uncertain deliveries are never replayed by this action.</Typography><Button variant="outlined" size="small" disabled={!!busy || dirty || !data.enabled || !data.verified_at || !!data.last_error} onClick={() => action('retry', async () => {
          const r = await api.post('/settings/smtp/retry-failed', {});
          setData(r.data.data);
          setNotice(r.data.message);
        })}>Retry failed automated emails</Button></Box>{!data.events.length ? <Typography variant="body2" color="text.secondary">Your test and business email attempts will appear here.</Typography> : <Stack sx={{
        gap: 1.5
      }}>{data.events.map(event => <Box key={event.id} sx={{
          border: '1px solid #E2E8F0',
          p: 1.5,
          borderRadius: 2,
          minWidth: 0,
          overflowWrap: 'anywhere'
        }}><Stack direction="row" sx={{
            gap: 1,
            justifyContent: 'space-between',
            flexWrap: 'wrap'
          }}><Typography fontWeight={700} variant="body2">{event.subject}</Typography><Chip size="small" color={event.status === 'accepted' ? 'success' : event.status === 'uncertain' ? 'warning' : 'error'} label={event.status === 'accepted' ? 'Accepted by provider' : event.status} /></Stack><Typography variant="caption" color="text.secondary">To: {event.recipient} | {when(event.created_at)}</Typography>{event.error_code && <Typography variant="body2" color="error" sx={{
            mt: 1
          }}>{errors[event.error_code] || 'Email was not accepted. Check your company SMTP settings.'}</Typography>}</Box>)}</Stack>}</Paper>
 </Stack>;
}
