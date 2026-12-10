import { useCallback, useEffect, useState } from 'react';
import { Alert, Accordion, AccordionSummary, AccordionDetails, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogTitle, DialogContent, DialogActions, Divider, FormControlLabel, MenuItem, Paper, Radio, RadioGroup, Stack, Switch, TextField, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import api from '../../api/axios';
import toast from 'react-hot-toast';
import useWorkspaceNavigate from '../../hooks/useWorkspaceNavigate';
const labels = {
  customer_name: 'Customer name',
  mobile_number: 'Mobile number',
  email: 'Email',
  address: 'Address',
  city: 'City',
  state: 'State',
  pincode: 'PIN code',
  required_kw: 'Required capacity (kW)',
  solar_requirement: 'Customer type'
};
const standard = [['full_name', 'Full name'], ['first_name', 'First name'], ['last_name', 'Last name'], ['phone_number', 'Phone number'], ['email', 'Email'], ['street_address', 'Street address'], ['city', 'City'], ['state', 'State'], ['postal_code', 'Postal code']].map(([key, label]) => ({
  key,
  label
}));
const card = {
  p: {
    xs: 2,
    sm: 2.5
  },
  borderRadius: 3,
  borderColor: '#E2E8F0',
  boxShadow: 'none',
  minWidth: 0
};
const date = value => value ? new Date(value).toLocaleString('en-IN', {
  timeZone: 'Asia/Kolkata'
}) : 'No events yet';
function Section({
  number,
  title,
  description,
  children,
  action
}) {
  return <Paper variant="outlined" sx={card}><Stack direction="row" sx={{
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: 1.5,
      mb: 2,
      flexWrap: 'wrap'
    }}><Stack direction="row" sx={{
        gap: 1.5,
        alignItems: 'flex-start'
      }}><Box sx={{
          width: 34,
          height: 34,
          borderRadius: 1.5,
          bgcolor: '#FFF1E8',
          color: '#C2410C',
          display: 'grid',
          placeItems: 'center',
          fontWeight: 800,
          flexShrink: 0
        }}>{number}</Box><Box><Typography fontWeight={800}>{title}</Typography><Typography variant="body2" color="text.secondary" sx={{
            mt: .5
          }}>{description}</Typography></Box></Stack>{action}</Stack>{children}</Paper>;
}
export default function MetaLeadAdsSettings() {
  const navigate = useWorkspaceNavigate();
  const [data, setData] = useState(null),
    [draft, setDraft] = useState(null),
    [baseVersion, setBaseVersion] = useState('new'),
    [connection, setConnection] = useState({}),
    [availablePages, setAvailablePages] = useState([]),
    [tickets, setTickets] = useState([]),
    [pageCursor, setPageCursor] = useState(null),
    [formCursors, setFormCursors] = useState({}),
    [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [page, setPage] = useState(1),
    [mappingForm, setMappingForm] = useState(null),
    [mapDraft, setMapDraft] = useState({}),
    [samples, setSamples] = useState({}),
    [preview, setPreview] = useState(null),
    [previewError, setPreviewError] = useState('');
  const load = useCallback(async (reset = false, requestedPage = page) => {
    const response = await api.get('/integrations/meta_ads/workspace', {
      params: {
        page: requestedPage
      }
    });
    const next = response.data.data;
    setData(next);
    if (reset) {
      setDraft({
        ...next.settings,
        enabled: next.enabled
      });
      setConnection({
        api_version: next.api_version,
        app_id: next.app_id,
        access_token: '',
        app_secret: '',
        webhook_key: next.webhook_key
      });
      setBaseVersion(next.version);
      setTickets([]);
      setAvailablePages(next.settings.pages);
    }
    return next;
  }, [page]);
  useEffect(() => {
    let active = true;
    load(true).catch(e => {
      if (active) setError(e.response?.data?.message || 'Meta settings could not load.');
    });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!data) return;
    const timer = setInterval(() => load(false).catch(() => {}), 20000);
    return () => clearInterval(timer);
  }, [!!data, page, load]);
  const action = async (key, work) => {
    if (busy) return;
    setBusy(key);
    setError('');
    try {
      await work();
    } catch (e) {
      const message = e.response?.data?.message || 'Request could not complete. Please retry.';
      setError(message);
      toast.error(message);
    } finally {
      setBusy('');
    }
  };
  const save = () => action('save', async () => {
    const response = await api.put('/integrations/meta_ads/workspace', {
      version: baseVersion,
      settings: draft,
      enabled: draft.enabled,
      connection,
      page_tickets: tickets
    });
    await load(true);
    toast.success(response.data.message);
  });
  const copy = async value => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Copied');
    } catch {
      toast.error('Select the text and copy it manually.');
    }
  };
  const discover = after => action('pages', async () => {
    const r = await api.post('/integrations/meta_ads/pages', {
      after
    });
    setAvailablePages(previous => Array.from(new Map([...previous, ...r.data.data.pages].map(p => [p.id, p])).values()));
    setTickets(previous => [...previous, r.data.data.ticket].slice(-20));
    setPageCursor(r.data.data.next_cursor);
  });
  const selectPage = (item, checked) => setDraft(previous => {
    const pages = checked ? [...previous.pages, item] : previous.pages.filter(p => p.id !== item.id);
    const forms = Object.fromEntries(Object.entries(previous.forms || {}).filter(([, f]) => pages.some(p => p.id === f.page_id)));
    return {
      ...previous,
      pages,
      forms,
      selected_form_ids: previous.selected_form_ids.filter(id => !previous.forms?.[id] || forms[id])
    };
  });
  const discoverForms = (pageId, after) => action('forms-' + pageId, async () => {
    const r = await api.post('/integrations/meta_ads/forms', {
      page_id: pageId,
      after
    });
    setDraft(previous => ({
      ...previous,
      forms: {
        ...previous.forms,
        ...Object.fromEntries(r.data.data.forms.map(f => [f.id, {
          ...f,
          mapping: previous.forms?.[f.id]?.mapping || {}
        }]))
      }
    }));
    setFormCursors(previous => ({
      ...previous,
      [pageId]: r.data.data.next_cursor
    }));
  });
  const openMapping = id => {
    setMappingForm(id);
    setMapDraft(id === 'default' ? draft.mapping : draft.forms[id].mapping || {});
    setSamples({});
    setPreview(null);
    setPreviewError('');
  };
  const activeFields = mappingForm && mappingForm !== 'default' ? draft?.forms[mappingForm]?.fields?.length ? draft.forms[mappingForm].fields : standard : standard;
  const mappingOptions = Array.from(new Map([...standard, ...(activeFields || []), ...Object.values(draft?.forms || {}).flatMap(f => f.fields || [])].map(f => [f.key, f])).values());
  const mappingSettings = () => mappingForm === 'default' ? {
    ...draft,
    mapping: mapDraft
  } : {
    ...draft,
    forms: {
      ...draft.forms,
      [mappingForm]: {
        ...draft.forms[mappingForm],
        mapping: mapDraft
      }
    }
  };
  const previewMapping = async () => {
    setPreviewError('');
    setPreview(null);
    setBusy('preview');
    try {
      const r = await api.post('/integrations/meta_ads/preview', {
        settings: mappingSettings(),
        form_id: mappingForm === 'default' ? '' : mappingForm,
        fields: activeFields.map(f => ({
          name: f.key,
          values: [samples[f.key] || '']
        }))
      });
      setPreview(r.data.data);
    } catch (e) {
      setPreviewError(e.response?.data?.message || 'Name and a valid Indian mobile number are required. Check the mapping and sample answers.');
    } finally {
      setBusy('');
    }
  };
  if (!data || !draft) return <Box>{error ? <Alert severity="error" action={<Button onClick={() => action('load', () => load(true))}>Retry</Button>}>{error}</Alert> : <CircularProgress size={26} />}</Box>;
  const dirty = baseVersion !== data.version || JSON.stringify({
    ...draft,
    enabled: undefined
  }) !== JSON.stringify(data.settings) || draft.enabled !== data.enabled || !!connection.access_token || !!connection.app_secret || connection.api_version !== data.api_version || connection.app_id !== data.app_id || connection.webhook_key !== data.webhook_key;
  const webhook = `${window.location.origin}/api/integrations/webhooks/meta_ads`;
  const pending = (data.stats.queued || 0) + (data.stats.processing || 0),
    failed = (data.stats.failed || 0) + (data.stats.rejected || 0);
  return <Stack sx={{
    gap: 2.5,
    minWidth: 0,
    '& .MuiTypography-root': {
      overflowWrap: 'anywhere'
    }
  }}>
 <Box><Stack direction="row" sx={{
        justifyContent: 'space-between',
        gap: 1,
        flexWrap: 'wrap',
        alignItems: 'center'
      }}><Box><Typography variant="h6" fontWeight={800}>Meta Lead Ads</Typography><Typography variant="body2" color="text.secondary" sx={{
            mt: .5
          }}>Facebook and Instagram instant-form leads, directly in All Leads.</Typography></Box><Chip size="small" color={data.enabled ? 'success' : 'default'} label={data.enabled ? 'Auto-sync on' : 'Auto-sync paused'} /></Stack></Box>
 {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
 <Box sx={{
      display: 'grid',
      gridTemplateColumns: {
        xs: 'repeat(2,minmax(0,1fr))',
        md: 'repeat(4,minmax(0,1fr))'
      },
      gap: 1.5
    }}>{[['Connected Pages', data.settings.pages.length], ['Imported', data.stats.imported || 0], ['Queued', pending], ['Needs attention', failed]].map(([label, value]) => <Paper key={label} variant="outlined" sx={{
        p: 2,
        borderRadius: 2.5
      }}><Typography variant="caption" color="text.secondary">{label}</Typography><Typography variant="h5" fontWeight={800}>{value}</Typography></Paper>)}</Box>
 {data.advanced_mode && data.enabled && <Alert severity="info">Your existing connection stays active. Save the settings below once to use form mapping, automatic retries and the new sync activity view.</Alert>}
 <Section number="01" title="Connected Facebook Pages" description="Choose the Pages whose lead forms should send enquiries to this company." action={<Button size="small" variant="outlined" disabled={!!busy || dirty || !data.has_access_token} onClick={() => discover()}>Discover Pages</Button>}>
 {!availablePages.length && <Typography variant="body2" color="text.secondary">Complete Connection settings below, save, then discover your authorised Pages.</Typography>}
 <Stack sx={{
        gap: 1
      }}>{availablePages.map(item => <Box key={item.id} sx={{
          border: '1px solid #E2E8F0',
          borderRadius: 2,
          p: 1.25,
          display: 'flex',
          alignItems: 'center',
          gap: 1
        }}><Checkbox inputProps={{
            'aria-label': `Connect ${item.name}`
          }} checked={draft.pages.some(p => p.id === item.id)} onChange={e => selectPage(item, e.target.checked)} disabled={!!busy} /><Box sx={{
            minWidth: 0,
            flex: 1
          }}><Typography fontWeight={700} variant="body2">{item.name}</Typography><Typography variant="caption" color="text.secondary">Page ID: {item.id}</Typography></Box><Chip size="small" label={data.settings.pages.some(p => p.id === item.id) ? 'Saved' : 'Available'} /></Box>)}</Stack>
 {pageCursor && <Button size="small" disabled={!!busy} onClick={() => discover(pageCursor)}>Load more Pages</Button>}
 {dirty && <Typography variant="caption" color="text.secondary" sx={{
        display: 'block',
        mt: 1
      }}>Save your changes before discovering Pages or loading forms for a new Page.</Typography>}
 </Section>
 <Section number="02" title="Which lead forms should sync?" description="All forms also covers new forms created later on your selected Pages.">
 <RadioGroup value={draft.form_mode} onChange={e => setDraft(p => ({
        ...p,
        form_mode: e.target.value
      }))}><FormControlLabel value="all" control={<Radio />} label="All current and future lead forms (recommended)" /><FormControlLabel value="selected" control={<Radio />} label="Only the forms I select below" /></RadioGroup>
 {draft.form_mode === 'all' && <Alert severity="success" sx={{
        my: 1.5
      }}>New forms on these Pages are included automatically. Standard name and phone fields are matched automatically; custom questions can use a saved field mapping.</Alert>}
 <Stack sx={{
        gap: 2,
        mt: 2
      }}>{draft.pages.map(item => <Box key={item.id} sx={{
          border: '1px solid #E2E8F0',
          borderRadius: 2,
          p: 1.5
        }}><Stack direction="row" sx={{
            gap: 1,
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            alignItems: 'center',
            mb: 1
          }}><Typography variant="body2" fontWeight={800}>{item.name}</Typography><Stack direction="row" useFlexGap sx={{
              gap: 1,
              flexWrap: 'wrap'
            }}><Button size="small" disabled={!!busy || !data.settings.pages.some(p => p.id === item.id)} onClick={() => discoverForms(item.id)}>Load forms</Button><Button size="small" variant="outlined" disabled={!!busy || dirty} onClick={() => action('subscribe', async () => {
                const r = await api.post('/integrations/meta_ads/subscribe', {
                  page_id: item.id
                });
                toast.success(r.data.message);
              })}>Enable Page delivery</Button></Stack></Stack>
 {Object.entries(draft.forms || {}).filter(([, f]) => f.page_id === item.id).map(([id, form]) => <Box key={id} sx={{
            py: 1.25,
            borderTop: '1px solid #E9EDF5',
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            flexWrap: 'wrap'
          }}>{draft.form_mode === 'selected' && <Checkbox checked={draft.selected_form_ids.includes(id)} onChange={e => setDraft(p => ({
              ...p,
              selected_form_ids: e.target.checked ? [...p.selected_form_ids, id] : p.selected_form_ids.filter(x => x !== id)
            }))} inputProps={{
              'aria-label': `Sync ${form.name}`
            }} />}<Box sx={{
              flex: '1 1 180px',
              minWidth: 0
            }}><Typography variant="body2" fontWeight={700}>{form.name}</Typography><Typography variant="caption" color="text.secondary">Form ID: {id}</Typography></Box>{draft.form_mode === 'all' && <Chip label="Auto included" size="small" />}<Button size="small" variant="outlined" onClick={() => openMapping(id)}>Map fields</Button></Box>)}
 {formCursors[item.id] && <Button size="small" disabled={!!busy} onClick={() => discoverForms(item.id, formCursors[item.id])}>Load more forms</Button>}
 </Box>)}</Stack>
 </Section>
 <Section number="03" title="Default field mapping" description="Standard Meta contact fields work automatically. Set a default mapping, or customise each form above." action={<Button size="small" variant="outlined" onClick={() => openMapping('default')}>Edit default mapping</Button>}>
 <Box sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(2,minmax(0,1fr))'
        },
        gap: 1.5
      }}>{Object.entries(labels).map(([key, label]) => <Box key={key} sx={{
          p: 1.5,
          bgcolor: '#F8FAFC',
          borderRadius: 2
        }}><Typography variant="caption" color="text.secondary">{label}</Typography><Typography variant="body2" fontWeight={600}>{draft.mapping[key] === '__ignore__' ? 'Not imported' : draft.mapping[key] || 'Automatic match'}</Typography></Box>)}</Box>
 <FormControlLabel sx={{
        mt: 1.5
      }} control={<Checkbox checked={draft.include_answers} onChange={e => setDraft(p => ({
        ...p,
        include_answers: e.target.checked
      }))} />} label="Keep additional form answers in the lead remarks" />
 </Section>
 <Section number="04" title="Automatic lead sync" description="New enquiries are imported as New Lead with source Meta Ads. Repeat enquiries link to the existing record without creating a duplicate.">
 <FormControlLabel control={<Switch checked={draft.enabled} onChange={e => setDraft(p => ({
        ...p,
        enabled: e.target.checked
      }))} />} label={draft.enabled ? 'Auto-sync enabled' : 'Auto-sync paused'} />
 <Stack direction="row" sx={{
        gap: 1,
        flexWrap: 'wrap',
        mt: 1.5
      }}><Button variant="contained" disabled={!!busy} onClick={save}>{busy === 'save' ? 'Saving...' : 'Save Meta settings'}</Button><Button variant="outlined" disabled={!!busy || dirty || !data.has_access_token} onClick={() => action('check', async () => {
          const r = await api.post('/integrations/meta_ads/check', {});
          await load(false);
          toast.success(r.data.message);
        })}>Check connection</Button><Button variant="text" onClick={() => navigate('/leads')}>Open All Leads</Button></Stack>
 <Typography variant="caption" color="text.secondary" sx={{
        display: 'block',
        mt: 1.5
      }}>Access checked: {data.verified_at ? date(data.verified_at) : 'Not checked yet'} | Last Meta event: {date(data.last_event_at)}</Typography>
 </Section>
 <Accordion defaultExpanded={!data.has_access_token || !data.has_app_secret} disableGutters elevation={0} sx={{
      border: '1px solid #E2E8F0',
      borderRadius: '12px !important',
      '&:before': {
        display: 'none'
      }
    }}><AccordionSummary expandIcon={<ExpandMoreIcon />}><Box><Typography fontWeight={800}>Connection settings</Typography><Typography variant="caption" color="text.secondary">Existing credentials are saved securely. Use this section to connect or reconnect Meta.</Typography></Box></AccordionSummary><AccordionDetails><Stack sx={{
          gap: 2
        }}>
 <Box sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              sm: '1fr 1fr'
            },
            gap: 2
          }}>{[['app_id', 'Meta App ID (for Page delivery setup)'], ['api_version', 'Meta Graph API version'], ['access_token', 'Access token'], ['app_secret', 'Meta app secret']].map(([key, label]) => <TextField key={key} size="small" label={label} type={['access_token', 'app_secret'].includes(key) ? 'password' : 'text'} autoComplete="new-password" value={connection[key] || ''} onChange={e => setConnection(p => ({
              ...p,
              [key]: e.target.value
            }))} helperText={key === 'access_token' ? data.has_access_token ? 'Saved securely. Leave blank to keep it.' : 'Use a token authorised for this business and its Pages.' : key === 'app_secret' ? data.has_app_secret ? 'Saved securely. Leave blank to keep it.' : 'Required for signed Meta webhooks.' : 'Use the values from your existing Meta app.'} />)}</Box>
 <TextField size="small" label="Webhook callback URL" value={webhook} slotProps={{
            input: {
              readOnly: true
            }
          }} /><Stack direction="row" sx={{
            gap: 1,
            flexWrap: 'wrap'
          }}><Button variant="outlined" onClick={() => copy(webhook)}>Copy callback URL</Button><Button component="a" href="https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-leadgen/" target="_blank" rel="noopener noreferrer">Meta setup guide</Button></Stack>
 <TextField size="small" label="Webhook verify token" value={connection.webhook_key || ''} onChange={e => setConnection(p => ({
            ...p,
            webhook_key: e.target.value
          }))} helperText="Keep the existing value for a connected app. Changing it also requires updating Meta webhook verification." />
 {!availablePages.length && <TextField size="small" label="Existing Facebook Page ID" value={draft.pages[0]?.id || ''} onChange={e => setDraft(p => ({
            ...p,
            pages: e.target.value ? [{
              id: e.target.value,
              name: e.target.value
            }] : []
          }))} helperText="For an existing Page-token connection, enter the authorised Page ID, save, then discover Pages." />}
 <Alert severity="info">Meta must grant Page lead access and webhook permissions to your app. If Meta revokes access, reconnect here. After the one-time Meta app/webhook setup, routine form selection and mapping are managed in this CRM.</Alert>
 <Button sx={{
            alignSelf: 'flex-start'
          }} variant="contained" disabled={!!busy} onClick={save}>Save connection and settings</Button>
 </Stack></AccordionDetails></Accordion>
 <Paper variant="outlined" sx={card}><Stack direction="row" sx={{
        justifyContent: 'space-between',
        gap: 1,
        flexWrap: 'wrap',
        alignItems: 'center',
        mb: 2
      }}><Box><Typography fontWeight={800}>Recent lead sync activity</Typography><Typography variant="caption" color="text.secondary">Queued leads retry automatically. Update mapping or reconnect, then retry an item that needs attention.</Typography></Box><Button startIcon={<SyncOutlinedIcon />} size="small" disabled={!!busy} onClick={() => action('refresh', () => load(false))}>Refresh</Button></Stack>
 {!data.jobs.length && <Alert severity="info">No leads in the new sync queue yet. Submit a real test through your Meta lead form after saving these settings.</Alert>}
 <Stack sx={{
        gap: 1.5
      }}>{data.jobs.map(job => <Box key={job.leadgen_id} sx={{
          border: '1px solid #E2E8F0',
          borderRadius: 2,
          p: 1.5
        }}><Stack direction="row" sx={{
            justifyContent: 'space-between',
            gap: 1,
            flexWrap: 'wrap',
            mb: .5
          }}><Typography variant="body2" fontWeight={700}>{draft.forms[job.form_id]?.name || `Form ${job.form_id}`}</Typography><Chip size="small" color={['imported', 'linked_existing'].includes(job.status) ? 'success' : ['failed', 'rejected'].includes(job.status) ? 'error' : 'default'} label={job.status.replaceAll('_', ' ')} /></Stack><Typography variant="caption" color="text.secondary">{date(job.received_at)} | Meta lead {job.leadgen_id}{job.lead_id ? ` | CRM lead #${job.lead_id}` : ''}{job.ad_id ? ` | Ad ${job.ad_id}` : ''}</Typography>{job.last_error && <Alert severity={job.status === 'queued' ? 'warning' : 'error'} sx={{
            mt: 1
          }}>{job.last_error}</Alert>}{['failed', 'rejected', 'skipped'].includes(job.status) && <Button size="small" sx={{
            mt: 1
          }} disabled={!!busy || !data.enabled} onClick={() => action('retry', async () => {
            const r = await api.post(`/integrations/meta_ads/jobs/${job.leadgen_id}/retry`, {});
            toast.success(r.data.message);
            await load(false);
          })}>Retry this lead</Button>}</Box>)}</Stack>
 {data.total > 20 && <Stack direction="row" sx={{
        justifyContent: 'space-between',
        alignItems: 'center',
        mt: 2
      }}><Button disabled={page === 1 || !!busy} onClick={() => action('page', async () => {
          await load(false, page - 1);
          setPage(p => p - 1);
        })}>Previous</Button><Typography variant="caption">Page {page}</Typography><Button disabled={page * 20 >= data.total || !!busy} onClick={() => action('page', async () => {
          await load(false, page + 1);
          setPage(p => p + 1);
        })}>Next</Button></Stack>}
 {!!data.events.length && <Accordion elevation={0} sx={{
        mt: 2
      }}><AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography variant="body2" fontWeight={700}>Provider event history</Typography></AccordionSummary><AccordionDetails><Stack sx={{
            gap: 1.5
          }}>{data.events.map(event => <Box key={event.id}><Typography variant="body2">{event.status.replaceAll('_', ' ')}{event.lead_id ? ` | Lead #${event.lead_id}` : ''}</Typography><Typography variant="caption" color="text.secondary">{date(event.created_at)}{event.detail ? ` | ${event.detail}` : ''}</Typography></Box>)}</Stack></AccordionDetails></Accordion>}
 </Paper>
 {!!mappingForm && <Dialog open fullWidth maxWidth="md" onClose={() => !busy && setMappingForm(null)} slotProps={{
      paper: {
        sx: {
          borderRadius: 3,
          bgcolor: '#FFFFFF',
          backgroundImage: 'none',
          m: 1.5,
          maxWidth: 'calc(100% - 24px)'
        }
      }
    }}><DialogTitle sx={{
        fontWeight: 800
      }}>{mappingForm === 'default' ? 'Default field mapping' : `Map fields: ${draft.forms[mappingForm]?.name}`}</DialogTitle><DialogContent dividers><Alert severity="info" sx={{
          mb: 2
        }}>Name and a valid Indian mobile number are required to create a CRM lead. Automatic match recognises standard Meta contact fields. Preview checks sample answers without creating a lead.</Alert><Box sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            sm: 'repeat(2,minmax(0,1fr))'
          },
          gap: 2
        }}>{Object.entries(labels).map(([key, label]) => <TextField key={key} select fullWidth size="small" label={label} value={mapDraft[key] || ''} onChange={e => setMapDraft(p => ({
            ...p,
            [key]: e.target.value
          }))}><MenuItem value="">{mappingForm === 'default' ? 'Automatic match' : 'Use default / automatic match'}</MenuItem>{!['customer_name', 'mobile_number'].includes(key) && <MenuItem value="__ignore__">Do not import</MenuItem>}{mappingOptions.map(option => <MenuItem key={option.key} value={option.key}>{option.label} ({option.key})</MenuItem>)}</TextField>)}</Box><Divider sx={{
          my: 2.5
        }} /><Typography fontWeight={800} sx={{
          mb: 1.5
        }}>Example answers for preview</Typography><Box sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            sm: '1fr 1fr'
          },
          gap: 1.5,
          maxHeight: 300,
          overflowY: 'auto',
          p: .5
        }}>{activeFields.map(field => <TextField key={field.key} size="small" label={field.label || field.key} value={samples[field.key] || ''} onChange={e => setSamples(p => ({
            ...p,
            [field.key]: e.target.value
          }))} />)}</Box><Button variant="outlined" sx={{
          mt: 2
        }} disabled={!!busy} onClick={previewMapping}>Preview mapping</Button>{previewError && <Alert severity="error" sx={{
          mt: 2
        }}>{previewError}</Alert>}{preview && <Alert severity="success" sx={{
          mt: 2
        }}>Preview: {preview.customer_name} | {preview.mobile_number}{preview.email ? ` | ${preview.email}` : ''}. No CRM lead was created.</Alert>}</DialogContent><DialogActions sx={{
        p: 2,
        flexWrap: 'wrap',
        gap: 1
      }}><Button disabled={!!busy} onClick={() => setMappingForm(null)}>Cancel</Button><Button variant="contained" disabled={!!busy} onClick={() => {
          setDraft(mappingSettings());
          setMappingForm(null);
        }}>Use this mapping</Button></DialogActions></Dialog>}
 </Stack>;
}
