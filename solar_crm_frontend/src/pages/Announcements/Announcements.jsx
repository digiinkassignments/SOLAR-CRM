import { useEffect, useState, useCallback, useRef } from 'react';
import { Box, Paper, Stack, Typography, Button, Tabs, Tab, TextField, MenuItem, Alert, Chip, Dialog, DialogTitle, DialogContent, DialogActions, Stepper, Step, StepLabel, Checkbox, FormControlLabel, Table, TableHead, TableBody, TableRow, TableCell, TableContainer, Pagination, CircularProgress, LinearProgress } from '@mui/material';
import CampaignOutlined from '@mui/icons-material/CampaignOutlined';
import AddOutlined from '@mui/icons-material/AddOutlined';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import RefreshOutlined from '@mui/icons-material/RefreshOutlined';
import { ResponsiveContainer, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import Papa from 'papaparse';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
const panel = {
  p: {
    xs: 2,
    md: 3
  },
  border: '1px solid #E2E8F0',
  borderRadius: 3,
  boxShadow: 'none'
};
const format = n => Number(n || 0).toLocaleString('en-IN', {
  timeZone: 'Asia/Kolkata'
});
const iso = d => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(d);
const defaults = () => ({
  from: iso(new Date(Date.now() - 29 * 86400000)),
  to: iso(new Date())
});
const starter = `<div style="font-family:Arial,sans-serif;background:#f8fafc;padding:32px"><div style="max-width:600px;margin:auto;background:white;padding:32px;border-radius:12px"><h1 style="color:#c2410c">A brighter update</h1><p>Hello {{name}},</p><p>We have something new to share with you. Add your announcement here.</p><p>Warm regards,<br>Your team</p></div></div>`;
const draft = () => ({
  name: '',
  subject: 'An update from our team',
  html: starter,
  tracking: false,
  selection: {
    mode: 'all',
    group_ids: []
  },
  request_key: crypto.randomUUID()
});
const preview = html => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; font-src https:; base-uri 'none'; form-action 'none'"></head><body style="margin:0;overflow-wrap:anywhere">${html}</body></html>`;
function Status({
  value
}) {
  return <Chip size="small" label={value} color={['completed', 'accepted', 'delivered'].includes(value) ? 'success' : ['failed', 'bounced'].includes(value) ? 'error' : ['queued', 'sending'].includes(value) ? 'info' : 'default'} variant="outlined" />;
}
export default function Announcements() {
  const {
      user
    } = useAuth(),
    navigate = useNavigate();
  const [kind, setKind] = useState('leads'),
    [tab, setTab] = useState(0),
    [data, setData] = useState(null),
    [range, setRange] = useState(defaults),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [form, setForm] = useState(draft),
    [step, setStep] = useState(0),
    [audience, setAudience] = useState(null),
    [consent, setConsent] = useState(false),
    [testTo, setTestTo] = useState(''),
    [templateId, setTemplateId] = useState('starter');
  const loadRevision = useRef(0),
    busyRef = useRef(false);
  const [groupPage, setGroupPage] = useState(0);
  const [group, setGroup] = useState(null),
    [rowsText, setRowsText] = useState(''),
    [importInfo, setImportInfo] = useState(''),
    [detail, setDetail] = useState(null),
    [detailPage, setDetailPage] = useState(0),
    [statusFilter, setStatusFilter] = useState(''),
    [confirm, setConfirm] = useState(null),
    [delivery, setDelivery] = useState(null),
    [templateEdit, setTemplateEdit] = useState(null);
  const [renderedPreview,setRenderedPreview]=useState({html:'',subject:'',has_recipient:false}),[previewLoading,setPreviewLoading]=useState(false),[previewError,setPreviewError]=useState('');
  const builtins=(data?.builtins||[]).filter(t=>t.kind===kind);
  const settingsPath = Number(user?.role_id) === 2 ? '/manager/settings?tab=1' : '/settings?tab=1';
  const load = useCallback(async () => {
    const revision = ++loadRevision.current;
    setLoading(true);
    try {
      const r = await api.get('/announcements', {
        params: {
          kind,
          ...range
        }
      });
      if (revision === loadRevision.current) {
        setData(r.data.data);
        setError('');
      }
    } catch (e) {
      if (revision === loadRevision.current) setError(e.response?.data?.message || 'Could not load announcements.');
    } finally {
      if (revision === loadRevision.current) setLoading(false);
    }
  }, [kind, range.from, range.to]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    const t = setInterval(() => load(), 30000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(()=>{if(templateId==='starter'&&builtins.length){const t=builtins[0];setTemplateId(t.id);setForm(f=>({...f,name:f.name||t.name,subject:t.subject,html:t.html}));}},[data?.builtins,kind,templateId]);
  const activeHtml=templateEdit?.html??form.html,activeSubject=templateEdit?.subject??form.subject;
  const selectionKey=JSON.stringify(form.selection),brandKey=JSON.stringify(data?.brand||{});
  useEffect(()=>{if(!data)return;const controller=new AbortController();setPreviewLoading(true);const timeout=setTimeout(async()=>{try{const r=await api.post('/announcements/preview',{name:'Preview',subject:activeSubject,html:activeHtml,kind,selection:JSON.parse(selectionKey)},{signal:controller.signal});setRenderedPreview(r.data.data);setPreviewError('');}catch(e){if(!controller.signal.aborted){setPreviewError(e.response?.data?.message||'Could not render the company preview.');setRenderedPreview({html:'',subject:'',has_recipient:false});}}finally{if(!controller.signal.aborted)setPreviewLoading(false);}},350);return()=>{clearTimeout(timeout);controller.abort();};},[activeHtml,activeSubject,kind,selectionKey,brandKey,!!data]);
  const run = async fn => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(e.response?.data?.message || e.message || 'Could not complete this action.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const update = (key, value) => setForm(f => ({
    ...f,
    [key]: value
  }));
  const reset = () => {
    setForm(draft());
    setStep(0);
    setAudience(null);
    setConsent(false);
    setTemplateId('starter');
  };
  const switchKind = (_, value) => {
    if (step > 0 && !window.confirm('Switch section and clear the unsent composer?')) return;
    setKind(value);
    reset();
    setDetail(null);
  };
  const review = () => run(async () => {
    const r = await api.post('/announcements/audience', {
      kind,
      selection: form.selection
    });
    setAudience(r.data.data);
    setStep(3);
  });
  const queue = () => run(async () => {
    const r = await api.post('/announcements/campaigns', {
      ...form,
      kind,
      audience_hash: audience.audience_hash
    });
    await api.post(`/announcements/campaigns/${r.data.data.id}/send`, {
      confirmed: true
    });
    toast.success('Announcement queued. Each recipient receives a separate company email.');
    reset();
    setTab(3);
    await load();
  });
  const chooseTemplate = value => {
    setTemplateId(value);
    if (value === 'blank') setForm(f => ({
      ...f,
      subject: '',
      html: '<p>Hello {{name}},</p><p>Your announcement here.</p>'
    }));else if (value === 'starter') setForm(f => ({
      ...f,
      subject: 'An update from our team',
      html: starter
    }));else {
      const t = [...builtins,...data.templates].find(t => String(t.id) === String(value));
      if (t) setForm(f => ({
        ...f,
        name:t.builtin?t.name:f.name,
        subject: t.subject,
        html: t.html
      }));
    }
  };
  const openGroup = async g => {
    setGroupPage(0);
    setImportInfo('');
    setRowsText('');
    if (g) {
      await run(async () => {
        const r = await api.get(`/announcements/groups/${g.id}`);
        setGroup(r.data.data);
      });
    } else setGroup({
      name: '',
      contacts: []
    });
  };
  const importFile = async file => {
    if (!file) return;
    await run(async () => {
      if (file.size > 2 * 1024 * 1024) throw Error('Use an Excel or CSV file up to 2 MB.');
      let rows;
      if (/\.csv$/i.test(file.name)) {
        const result = Papa.parse(await file.text(), {
          header: true,
          skipEmptyLines: 'greedy'
        });
        if (result.errors.length) throw Error('This CSV has invalid rows. Please correct it.');
        rows = result.data;
      } else if (/\.xlsx?$/i.test(file.name)) {
        const XLSX = await import('xlsx');
        const book = XLSX.read(await file.arrayBuffer(), {
          type: 'array',
          cellFormula: false,
          cellHTML: false,
          sheetRows: 10002
        });
        rows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], {
          defval: ''
        });
      } else throw Error('Choose .xlsx, .xls or .csv.');
      if (!rows.length || rows.length > 10000) throw Error('Use between 1 and 10,000 rows.');
      const keys = Object.keys(rows[0]);
      if (keys.length !== 2 || !keys.some(k => k.trim().toLowerCase() === 'name') || !keys.some(k => k.trim().toLowerCase() === 'email')) throw Error('Use exactly two column headers: Name and Email.');
      const imported = rows.map(r => ({
        name: String(r[keys.find(k => k.trim().toLowerCase() === 'name')] || '').trim(),
        email: String(r[keys.find(k => k.trim().toLowerCase() === 'email')] || '').trim()
      }));
      setGroupPage(0);
      setGroup(g => ({
        ...g,
        contacts: imported
      }));
      setImportInfo(`${format(imported.length)} rows loaded. Review the names and addresses, then save.`);
      setRowsText('');
    });
  };
  const pasteRows = () => {
    const result = Papa.parse(rowsText, {
      skipEmptyLines: 'greedy'
    });
    if (result.errors.length || result.data.some(r => r.length !== 2)) {
      toast.error('Use one Name,Email pair per line.');
      return;
    }
    setGroup(g => ({
      ...g,
      contacts: [...g.contacts, ...result.data.map(([name, email]) => ({
        name: name.trim(),
        email: email.trim()
      }))]
    }));
    setRowsText('');
  };
  const validRows = group?.contacts.filter(r => r.name && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(r.email)) || [];
  const saveGroup = () => run(async () => {
    const body = {
      ...group,
      kind
    };
    const r = group.id ? await api.put(`/announcements/groups/${group.id}`, body) : await api.post('/announcements/groups', body);
    toast.success(`${format(r.data.data.count)} contacts saved${r.data.data.duplicates ? ` · ${r.data.data.duplicates} duplicates removed` : ''}.`);
    setGroup(null);
    await load();
  });
  const groupSend = g => {
    reset();
    setForm(f => ({
      ...f,
      selection: {
        mode: 'groups',
        group_ids: [g.id]
      }
    }));
    setTab(0);
  };
  const loadDetail = useCallback(async (campaignId, page = 0, status = '') => {
    const r = await api.get(`/announcements/campaigns/${campaignId}`, {
      params: {
        page,
        status
      }
    });
    setDetail(r.data.data);
    setDetailPage(page);
  }, []);
  const command = (c, action) => setConfirm({
    text: `${action === 'send' ? 'Send / resume' : action === 'pause' ? 'Pause' : action === 'retry' ? 'Retry definite failures for' : 'Cancel'} “${c.name}”? ${action === 'send' ? `${format(c.recipient_count)} recipients were saved with this campaign.` : action === 'retry' ? 'Only definite failures are retried. Accepted, bounced and uncertain emails are not replayed.' : 'Emails already accepted cannot be recalled.'}`,
    execute: () => run(async () => {
      await api.post(`/announcements/campaigns/${c.id}/${action}`, {
        confirmed: true
      });
      setConfirm(null);
      await load();
    })
  });
  const daily = data?.daily || [],
    totals = daily.reduce((a, r) => {
      for (const k of ['attempted', 'accepted', 'delivered', 'opened', 'bounced', 'failed', 'uncertain']) a[k] = (a[k] || 0) + Number(r[k] || 0);
      return a;
    }, {});
  const previewHtml = preview(renderedPreview.html);
  return <Box sx={{
    p: {
      xs: 1.5,
      md: 3
    },
    maxWidth: 1800,
    mx: 'auto',
    minWidth: 0
  }}>
    <Stack direction="row" spacing={2} sx={{
      justifyContent: "space-between",
      alignItems: "center",
      mb: 2
    }}><Stack direction="row" spacing={1.5} sx={{
        alignItems: "center"
      }}><CampaignOutlined color="primary" /><Box><Typography variant="h5" sx={{
            fontWeight: 800
          }}>Announcement</Typography><Typography color="text.secondary" sx={{
            fontSize: 14
          }}>Company emails, reusable groups and daily campaign reports.</Typography></Box></Stack><Button startIcon={<RefreshOutlined />} onClick={load} disabled={loading} variant="outlined">Refresh</Button></Stack>
    <Paper sx={{
      ...panel,
      p: 0,
      mb: 2
    }}><Tabs value={kind} onChange={switchKind}><Tab value="leads" label="Leads" /><Tab value="customers" label="Customers" /></Tabs></Paper>
    {error && <Alert severity="error" sx={{
      mb: 2
    }}>{error}</Alert>}
    {data && <><Paper sx={{
        ...panel,
        mb: 2
      }}><Stack direction={{
          xs: 'column',
          sm: 'row'
        }} spacing={2} sx={{
          justifyContent: "space-between",
          alignItems: {
            sm: 'center'
          }
        }}><Box><Typography sx={{
              fontWeight: 700
            }}>{data.sender.from_name || 'Your company email'}</Typography><Typography color="text.secondary" sx={{
              fontSize: 14
            }}>{data.sender.from_email || 'Connect your company mailbox in Settings'}</Typography></Box><Stack direction="row" sx={{
            gap: 1,
            alignItems: "center"
          }}><Chip size="small" label={data.sender.enabled && data.sender.verified ? 'SMTP ready' : 'Setup required'} color={data.sender.enabled && data.sender.verified ? 'success' : 'warning'} /><Button onClick={() => navigate(settingsPath)} variant="outlined">Email settings</Button></Stack></Stack></Paper>
    <Paper sx={{
        ...panel,
        p: 0,
        mb: 2
      }}><Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto"><Tab label="Compose" /><Tab label="Groups / Master" /><Tab label="Templates" /><Tab label="Reports & history" /></Tabs></Paper>
    {loading && <LinearProgress sx={{
        mb: 1
      }} />}
    {tab === 0 && <Paper sx={panel}>
      <Stepper activeStep={step} alternativeLabel sx={{
          mb: 3
        }}>{['Select template', 'Recipients', 'HTML & preview', 'Review & send'].map(s => <Step key={s}><StepLabel>{s}</StepLabel></Step>)}</Stepper>
      {step === 0 && <Stack spacing={2} sx={{
          maxWidth: 760
        }}><Typography variant="h6" sx={{
            fontWeight: 750
          }}>Start with your message</Typography><TextField label="Announcement name" value={form.name} onChange={e => update('name', e.target.value)} inputProps={{
            maxLength: 150
          }} helperText="Filled automatically for ready-made templates. You can rename it." /><TextField select label="Select template" value={templateId} onChange={e => chooseTemplate(e.target.value)}>{!builtins.length&&<MenuItem value="starter">Simple announcement</MenuItem>}{builtins.map(t=><MenuItem key={t.id} value={t.id}>{t.name} (ready to use)</MenuItem>)}<MenuItem value="blank">Blank HTML</MenuItem>{data.templates.map(t => <MenuItem key={t.id} value={String(t.id)}>{t.name}</MenuItem>)}</TextField><Alert severity="info">Company name, logo, website and contact details come from current company Settings. Recipient details come from the selected audience; there is nothing to fill manually.</Alert><Typography sx={{fontSize:13}} color="text.secondary">Subject preview: {renderedPreview.subject}</Typography>{previewLoading&&<LinearProgress/>}{previewError&&<Alert severity="warning">{previewError}</Alert>}<Box component="iframe" title="Selected template preview" sandbox="" referrerPolicy="no-referrer" srcDoc={previewHtml} sx={{width:"100%",height:460,border:"1px solid #E2E8F0",borderRadius:2}}/></Stack>}
      {step === 1 && <Stack spacing={2}><Typography variant="h6" sx={{
            fontWeight: 750
          }}>Who should receive this?</Typography><Box sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              md: 'repeat(3,1fr)'
            },
            gap: 2
          }}>{[['all', `All ${kind === 'leads' ? 'Leads' : 'Customers'}`, kind === 'leads' ? 'All leads you can access, including eligible Meta leads.' : 'Every active customer in your company.'], ['mine', `My ${kind === 'leads' ? 'Leads' : 'Customers'}`, 'Records assigned directly to you.'], ['groups', 'Saved groups', 'Manually maintained categories such as Dubai or Punjab.']].map(([value, title, description]) => <Paper key={value} component="button" type="button" onClick={() => update('selection', {
              mode: value,
              group_ids: []
            })} sx={{
              ...panel,
              textAlign: 'left',
              cursor: 'pointer',
              borderColor: form.selection.mode === value ? 'primary.main' : '#E2E8F0',
              bgcolor: form.selection.mode === value ? '#fff7ed' : 'white'
            }}><Typography sx={{
                fontWeight: 750
              }}>{title}</Typography><Typography color="text.secondary" sx={{
                fontSize: 13,
                mt: 1
              }}>{description}</Typography></Paper>)}</Box>{form.selection.mode === 'groups' && <><TextField select label="Select groups" SelectProps={{
              multiple: true
            }} value={form.selection.group_ids} onChange={e => update('selection', {
              mode: 'groups',
              group_ids: e.target.value
            })}>{data.groups.map(g => <MenuItem key={g.id} value={g.id}>{g.name} · {format(g.contact_count)} contacts</MenuItem>)}</TextField>{!data.groups.length && <Alert severity="info">No groups yet. Open Groups / Master → Add group to import names and emails.</Alert>}</>}<Alert severity="info">Invalid addresses, duplicates and unsubscribed / bounced contacts are excluded. Group members are saved independently of CRM leads and customers.</Alert></Stack>}
      {step === 2 && <Stack spacing={2}>{previewLoading&&<LinearProgress/>}{previewError&&<Alert severity="error">{previewError}</Alert>}<TextField label="Email subject" value={form.subject} onChange={e => update('subject', e.target.value)} inputProps={{
            maxLength: 255
          }} /><Stack direction="row" sx={{
            gap: 1,
            flexWrap: "wrap"
          }}><Chip size="small" label="{{name}}" /><Chip size="small" label="{{email}}" /><Chip size="small" label="{{company_name}}" /><Chip size="small" label="{{company_logo}}" /><Chip size="small" label="{{website}}" /><Typography color="text.secondary" sx={{
              fontSize: 13
            }}>Personalised for each recipient · Preview uses sample data</Typography></Stack><Box sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              lg: '1fr 1fr'
            },
            gap: 2,
            minWidth: 0
          }}><Box minWidth={0}><Typography sx={{
                fontWeight: 700,
                mb: 1
              }}>HTML code</Typography><TextField aria-label="HTML code" multiline fullWidth minRows={19} maxRows={30} value={form.html} onChange={e => update('html', e.target.value)} slotProps={{
                input: {
                  sx: {
                    fontFamily: 'monospace',
                    fontSize: 13,
                    alignItems: 'flex-start'
                  }
                }
              }} /><Typography color="text.secondary" sx={{
                fontSize: 12,
                mt: 1
              }}>Paste email HTML. Scripts and forms are not allowed. An unsubscribe footer is added automatically.</Typography></Box><Box minWidth={0}><Stack direction="row" sx={{
                justifyContent: "space-between",
                mb: 1
              }}><Typography sx={{
                  fontWeight: 700
                }}>Email preview</Typography><Chip size="small" label="Company / audience preview" /></Stack><Box component="iframe" title="Announcement email preview" sandbox="" referrerPolicy="no-referrer" srcDoc={previewHtml} sx={{
                width: '100%',
                height: 505,
                border: '1px solid #E2E8F0',
                borderRadius: 2,
                bgcolor: '#fff'
              }} /></Box></Box><Stack direction={{
            xs: 'column',
            md: 'row'
          }} spacing={1}><TextField size="small" label="Test email address" type="email" value={testTo} onChange={e => setTestTo(e.target.value)} sx={{
              minWidth: 280
            }} /><Button variant="outlined" disabled={busy || !testTo || !form.subject} onClick={() => run(async () => {
              await api.post('/announcements/test', {
                ...form,
                to: testTo,
                name: form.name || 'Test'
              });
              toast.success('SMTP accepted the test email. Check the inbox or spam folder.');
            })}>Send test email</Button><Button onClick={() => setTemplateEdit({
              name: form.name,
              subject: form.subject,
              html: form.html
            })} variant="outlined">Save as template</Button></Stack><FormControlLabel control={<Checkbox checked={form.tracking} onChange={e => update('tracking', e.target.checked)} />} label="Track email opens with an image pixel" /><Typography color="text.secondary" sx={{
            fontSize: 12
          }}>Tracked opens are an estimate: image blocking can hide opens, and privacy proxies or scanners can create them.</Typography></Stack>}
      {step === 3 && audience && <Stack spacing={2} sx={{
          maxWidth: 850
        }}><Typography variant="h6" sx={{
            fontWeight: 750
          }}>Review your announcement</Typography><Typography><strong>{form.name}</strong><br />{form.subject}</Typography><Box sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2,minmax(0,1fr))',
            gap: 1
          }}>{[['Eligible recipients', audience.eligible], ['Invalid / no email', audience.invalid], ['Duplicates removed', audience.duplicates], ['Suppressed contacts', audience.unsubscribed]].map(([label, n]) => <Paper key={label} sx={{
              p: 2,
              border: '1px solid #E2E8F0',
              boxShadow: 'none'
            }}><Typography color="text.secondary" sx={{
                fontSize: 13
              }}>{label}</Typography><Typography variant="h5" sx={{
                fontWeight: 750
              }}>{format(n)}</Typography></Paper>)}</Box><Typography sx={{
            fontSize: 14
          }}>From: {data.sender.from_email || 'Not configured'} · {data.settings.per_minute} emails/minute</Typography><Typography color="text.secondary" sx={{
            fontSize: 13
          }}>Sample: {audience.sample.map(r => `${r.name} (${r.email})`).join(', ')}</Typography><Alert severity="info">The audience is checked again when you send. Emails enter a background queue and each person receives a separate message. SMTP acceptance is shown separately from confirmed delivery.</Alert><FormControlLabel control={<Checkbox checked={consent} onChange={e => setConsent(e.target.checked)} />} label="These contacts agreed to receive this company’s announcements." />{(!data.sender.enabled || !data.sender.verified) && <Alert severity="warning">Enable and verify Your company email in Settings before sending.</Alert>}</Stack>}
      <Stack direction="row" sx={{
          justifyContent: "space-between",
          mt: 3
        }}><Button disabled={step === 0 || busy} onClick={() => setStep(s => s - 1)} variant="outlined">Back</Button>{step < 3 ? <Button variant="contained" disabled={busy || !form.name.trim() || step === 1 && form.selection.mode === 'groups' && !form.selection.group_ids.length || step === 2 && (!form.subject.trim() || !form.html.trim())} onClick={() => step === 2 ? review() : setStep(s => s + 1)}>{busy ? 'Checking…' : 'Continue'}</Button> : <Button variant="contained" disabled={busy || !consent || !audience?.eligible || !data.sender.enabled || !data.sender.verified} onClick={queue}>{busy ? 'Queuing…' : `Send to ${format(audience?.eligible)} recipients`}</Button>}</Stack>
    </Paper>}
    {tab === 1 && <Stack spacing={2}><Stack direction="row" sx={{
          justifyContent: "space-between",
          alignItems: "center"
        }}><Box><Typography variant="h6" sx={{
              fontWeight: 750
            }}>Saved groups</Typography><Typography color="text.secondary" sx={{
              fontSize: 14
            }}>Create categories once, then reuse their email lists.</Typography></Box><Button variant="contained" startIcon={<AddOutlined />} onClick={() => openGroup()}>Add group</Button></Stack>{!data.groups.length ? <Paper sx={panel}><Typography sx={{
            fontWeight: 750
          }}>Your first group starts here</Typography><Typography color="text.secondary" sx={{
            mt: 1
          }}>Create Dubai, Australia, Punjab or any category. Upload an Excel file with just Name and Email.</Typography></Paper> : <Box sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            md: 'repeat(3,minmax(0,1fr))'
          },
          gap: 2
        }}>{data.groups.map(g => <Paper sx={panel} key={g.id}><Typography noWrap sx={{
              fontWeight: 750
            }}>{g.name}</Typography><Typography color="text.secondary" sx={{
              my: 1
            }}>{format(g.contact_count)} contacts</Typography><Stack direction="row" sx={{
              gap: 1,
              flexWrap: "wrap"
            }}><Button variant="contained" size="small" onClick={() => groupSend(g)}>Send mail</Button><Button size="small" onClick={() => openGroup(g)} variant="outlined">View / edit</Button><Button color="error" size="small" onClick={() => setConfirm({
                text: `Delete group “${g.name}”? Existing campaign history will stay.`,
                execute: () => run(async () => {
                  await api.delete(`/announcements/groups/${g.id}`);
                  setConfirm(null);
                  await load();
                })
              })} variant="outlined">Delete</Button></Stack></Paper>)}</Box>}</Stack>}
    {tab === 2 && <Stack spacing={2}><Stack direction="row" sx={{
          justifyContent: "space-between"
        }}><Typography variant="h6" sx={{
            fontWeight: 750
          }}>Email templates</Typography><Button variant="contained" startIcon={<AddOutlined />} onClick={() => setTemplateEdit({
            name: '',
            subject: 'An update from our team',
            html: starter
          })}>Add template</Button></Stack><Alert severity="info">5 ready-made templates for {kind==='leads'?'Leads':'Customers'}. Company branding and recipient details fill automatically. Use a template as-is, or save a customised copy.</Alert><Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'repeat(2,minmax(0,1fr))'},gap:2}}>{builtins.map(t=><Paper key={t.id} sx={panel}><Stack spacing={2}><Stack direction="row" sx={{justifyContent:'space-between',gap:2,alignItems:'center'}}><Typography sx={{fontWeight:750}}>{t.name}</Typography><Chip size="small" variant="outlined" color="primary" label="Ready to use"/></Stack><Typography sx={{fontSize:14}} color="text.secondary">{t.description}</Typography><Stack direction="row" sx={{gap:1,flexWrap:'wrap'}}><Button variant="contained" onClick={()=>{reset();setForm(f=>({...f,name:t.name,subject:t.subject,html:t.html}));setTemplateId(t.id);setTab(0);}}>Use template</Button><Button variant="outlined" onClick={()=>setTemplateEdit({...t,id:undefined,builtin:true})}>Preview / customise</Button></Stack></Stack></Paper>)}</Box><Typography variant="h6" sx={{fontWeight:750}}>Your saved templates</Typography>{!data.templates.length&&<Typography color="text.secondary">Your customised templates will appear here.</Typography>}{data.templates.map(t => <Paper sx={panel} key={t.id}><Stack direction={{
            xs: 'column',
            sm: 'row'
          }} sx={{
            justifyContent: "space-between",
            gap: 2
          }}><Box><Typography sx={{
                fontWeight: 750
              }}>{t.name}</Typography><Typography color="text.secondary">{t.subject}</Typography></Box><Stack direction="row"><Button onClick={() => {
                reset();
                setForm(f => ({
                  ...f,
                  subject: t.subject,
                  html: t.html
                }));
                setTemplateId(String(t.id));
                setTab(0);
              }} variant="outlined">Use template</Button><Button onClick={() => setTemplateEdit({
                ...t
              })} variant="outlined">Edit</Button><Button color="error" onClick={() => setConfirm({
                text: `Delete template “${t.name}”? Queued emails will stay unchanged.`,
                execute: () => run(async () => {
                  await api.delete(`/announcements/templates/${t.id}`);
                  setConfirm(null);
                  await load();
                })
              })} variant="outlined">Delete</Button></Stack></Stack></Paper>)}</Stack>}
    {tab === 3 && <Stack spacing={2}><Paper sx={panel}><Stack direction={{
            xs: 'column',
            md: 'row'
          }} sx={{
            justifyContent: "space-between",
            gap: 2,
            mb: 2
          }}><Box><Typography variant="h6" sx={{
                fontWeight: 750
              }}>Daily email performance</Typography><Typography color="text.secondary" sx={{
                fontSize: 13
              }}>Grouped by send-attempt date · India time (IST)</Typography></Box><Stack direction="row" sx={{
              gap: 1
            }}><TextField size="small" label="From" type="date" value={range.from} onChange={e => setRange(r => ({
                ...r,
                from: e.target.value
              }))} slotProps={{
                inputLabel: {
                  shrink: true
                }
              }} /><TextField size="small" label="To" type="date" value={range.to} onChange={e => setRange(r => ({
                ...r,
                to: e.target.value
              }))} slotProps={{
                inputLabel: {
                  shrink: true
                }
              }} /></Stack></Stack><Box sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'repeat(2,1fr)',
              lg: 'repeat(6,1fr)'
            },
            gap: 1,
            mb: 3
          }}>{[['Accepted', 'accepted'], ['Delivered', 'delivered'], ['Tracked opens', 'opened'], ['Bounced', 'bounced'], ['Failed', 'failed'], ['Uncertain', 'uncertain']].map(([label, key]) => <Box key={key} sx={{
              p: 2,
              bgcolor: '#F8FAFC',
              borderRadius: 2
            }}><Typography color="text.secondary" sx={{
                fontSize: 12
              }}>{label}</Typography><Typography variant="h5" sx={{
                fontWeight: 800
              }}>{format(totals[key])}</Typography></Box>)}</Box><Alert severity="info" sx={{
            mb: 2
          }}>{data.settings.provider_events ? 'Verified SendGrid delivery events enabled.' : 'Delivery and bounce events are not connected. Your SMTP mailbox reports acceptance; it does not automatically confirm delivery. Configure supported provider events below.'} Opens are unique tracked recipients, not a guaranteed count of people who read the email.</Alert>{daily.length ? <Box sx={{
            height: 300,
            width: '100%',
            minWidth: 0
          }}><ResponsiveContainer><BarChart data={daily.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === 'date' ? v : Number(v)])))}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tick={{
                  fontSize: 11
                }} /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="accepted" name="Accepted" fill="#C2410C" /><Bar dataKey="delivered" name="Delivered" fill="#059669" /><Bar dataKey="opened" name="Tracked opens" fill="#2563EB" /><Bar dataKey="bounced" name="Bounced" fill="#DC2626" /><Bar dataKey="failed" name="Failed" fill="#9333EA" /></BarChart></ResponsiveContainer></Box> : <Typography color="text.secondary" sx={{
            py: 5,
            textAlign: "center"
          }}>No send attempts in this date range.</Typography>}<TableContainer><Table size="small"><TableHead><TableRow>{['Send date (IST)', 'Attempted', 'Accepted', 'Delivered', 'Opens', 'Bounced', 'Failed', 'Uncertain'].map(s => <TableCell key={s}>{s}</TableCell>)}</TableRow></TableHead><TableBody>{daily.map(r => <TableRow key={r.date}>{['date', 'attempted', 'accepted', 'delivered', 'opened', 'bounced', 'failed', 'uncertain'].map(k => <TableCell key={k}>{k === 'date' ? r[k] : format(r[k])}</TableCell>)}</TableRow>)}</TableBody></Table></TableContainer>{Number(user?.role_id) === 1 && <Button sx={{
            mt: 2
          }} onClick={() => setDelivery({
            ...data.settings
          })} variant="outlined">Delivery tracking & sending limits</Button>}</Paper>
    <Typography variant="h6" sx={{
          fontWeight: 750
        }}>Campaign history</Typography>{!data.campaigns.length && <Paper sx={panel}>Your announcements and delivery results will appear here.</Paper>}{data.campaigns.map(c => <Paper key={c.id} sx={panel}><Stack direction={{
            xs: 'column',
            md: 'row'
          }} sx={{
            justifyContent: "space-between",
            gap: 2
          }}><Box><Stack direction="row" sx={{
                gap: 1,
                alignItems: "center"
              }}><Typography sx={{
                  fontWeight: 750
                }}>{c.name}</Typography><Status value={c.status} /></Stack><Typography color="text.secondary" sx={{
                fontSize: 13,
                mt: 1
              }}>{c.subject} · {new Date(c.created_at).toLocaleString('en-IN', {
                  timeZone: 'Asia/Kolkata'
                })}</Typography><Typography sx={{
                fontSize: 13,
                mt: 1
              }}>{format(c.recipient_count)} recipients · {format(c.accepted)} accepted · {format(c.delivered)} delivered · {format(c.opened)} opens · {format(c.bounced)} bounced · {format(c.failed)} failed · {format(c.uncertain)} uncertain</Typography></Box><Stack direction="row" sx={{
              gap: 1,
              flexWrap: "wrap",
              alignItems: "center"
            }}><Button onClick={() => run(() => {
                setStatusFilter('');
                return loadDetail(c.id);
              })} variant="outlined">View recipients</Button>{['draft', 'paused'].includes(c.status) && <Button disabled={busy} onClick={() => command(c, 'send')} variant="outlined">{c.status === 'draft' ? 'Send' : 'Resume'}</Button>}{c.status === 'queued' && <Button disabled={busy} onClick={() => command(c, 'pause')} variant="outlined">Pause</Button>}{Number(c.failed) > 0 && ['completed', 'paused'].includes(c.status) && <Button disabled={busy} onClick={() => command(c, 'retry')} variant="outlined">Retry failed</Button>}{['draft', 'paused', 'queued'].includes(c.status) && <Button color="error" disabled={busy} onClick={() => command(c, 'cancel')} variant="outlined">Cancel</Button>}</Stack></Stack></Paper>)}</Stack>}
    </>}
    {!data && loading && <Box py={8} textAlign="center"><CircularProgress /></Box>}
    <Dialog open={!!group} onClose={() => !busy && setGroup(null)} fullWidth maxWidth="md"><DialogTitle>{group?.id ? 'Edit group' : 'Add group'} · {kind === 'leads' ? 'Leads' : 'Customers'}</DialogTitle><DialogContent><Stack spacing={2} sx={{
          mt: 1
        }}><TextField label="Category name" value={group?.name || ''} onChange={e => setGroup(g => ({
            ...g,
            name: e.target.value
          }))} inputProps={{
            maxLength: 150
          }} /><Alert severity="info">Excel / CSV headers: <strong>Name</strong> and <strong>Email</strong> only. Up to 10,000 contacts. Upload replaces the current list in this editor; nothing changes until you save.</Alert><Stack direction="row" sx={{
            gap: 1
          }}><Button component="label" variant="outlined" startIcon={<UploadFileOutlined />} disabled={busy}>Upload Excel / CSV<input hidden type="file" accept=".xlsx,.xls,.csv" onChange={e => {
                importFile(e.target.files?.[0]);
                e.target.value = '';
              }} /></Button><Button onClick={() => {
              const blob = new Blob(['Name,Email\r\nRahul,rahul@example.com\r\n'], {
                  type: 'text/csv'
                }),
                url = URL.createObjectURL(blob),
                link = document.createElement('a');
              link.href = url;
              link.download = 'announcement-group-template.csv';
              link.click();
              URL.revokeObjectURL(url);
            }} variant="outlined">Download sample</Button></Stack><TextField label="Add contacts manually" multiline minRows={3} placeholder={'Rahul,rahul@example.com\nPriya,priya@example.com'} value={rowsText} onChange={e => setRowsText(e.target.value)} /><Button sx={{
            alignSelf: 'flex-start'
          }} disabled={!rowsText.trim()} onClick={pasteRows} variant="outlined">Add these contacts</Button>{importInfo && <Alert severity="success">{importInfo}</Alert>}<Typography sx={{
            fontWeight: 700
          }}>{format(group?.contacts.length)} rows · {format(validRows.length)} valid · {format((group?.contacts.length || 0) - validRows.length)} need correction</Typography><Typography color="text.secondary" sx={{
            fontSize: 12
          }}>Browse all contacts below. Correct invalid rows in your file and upload again. Duplicate email addresses are removed when saving.</Typography><TableContainer sx={{
            maxHeight: 300
          }}><Table size="small"><TableHead><TableRow><TableCell>Name</TableCell><TableCell>Email</TableCell><TableCell /></TableRow></TableHead><TableBody>{group?.contacts.slice(groupPage * 50, groupPage * 50 + 50).map((r, i) => <TableRow key={i}><TableCell>{r.name || 'Missing name'}</TableCell><TableCell sx={{
                    color: validRows.includes(r) ? 'inherit' : 'error.main'
                  }}>{r.email || 'Missing email'}</TableCell><TableCell><Button size="small" color="error" onClick={() => setGroup(g => ({
                      ...g,
                      contacts: g.contacts.filter((_, j) => j !== groupPage * 50 + i)
                    }))} variant="outlined">Remove</Button></TableCell></TableRow>)}</TableBody></Table></TableContainer><Pagination count={Math.max(1, Math.ceil((group?.contacts.length || 0) / 50))} page={groupPage + 1} onChange={(_, page) => setGroupPage(page - 1)} /></Stack></DialogContent><DialogActions><Button onClick={() => setGroup(null)} disabled={busy} variant="outlined">Cancel</Button><Button variant="contained" disabled={busy || !group?.name.trim() || !validRows.length || validRows.length !== group?.contacts.length} onClick={saveGroup}>Save group</Button></DialogActions></Dialog>
    <Dialog open={!!templateEdit} onClose={() => !busy && setTemplateEdit(null)} fullWidth maxWidth="lg"><DialogTitle>{templateEdit?.builtin?'Preview / customise ready-made template':templateEdit?.id ? 'Edit template' : 'Save template'}</DialogTitle><DialogContent><Stack spacing={2} sx={{
          mt: 1
        }}><TextField label="Template name" value={templateEdit?.name || ''} onChange={e => setTemplateEdit(t => ({
            ...t,
            name: e.target.value
          }))} /><TextField label="Subject" value={templateEdit?.subject || ''} onChange={e => setTemplateEdit(t => ({
            ...t,
            subject: e.target.value
          }))} /><Box sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              md: '1fr 1fr'
            },
            gap: 2
          }}><TextField multiline minRows={16} maxRows={25} label="Template HTML" value={templateEdit?.html || ''} onChange={e => setTemplateEdit(t => ({
              ...t,
              html: e.target.value
            }))} /><Box component="iframe" title="Template preview" sandbox="" referrerPolicy="no-referrer" srcDoc={previewHtml} sx={{
              width: '100%',
              height: 420,
              border: '1px solid #E2E8F0'
            }} /></Box></Stack></DialogContent><DialogActions><Button onClick={() => setTemplateEdit(null)} variant="outlined">Cancel</Button><Button variant="contained" disabled={busy || !templateEdit?.name || !templateEdit?.subject || !templateEdit?.html} onClick={() => run(async () => {
          if (templateEdit.id) await api.put(`/announcements/templates/${templateEdit.id}`, templateEdit);else await api.post('/announcements/templates', templateEdit);
          setTemplateEdit(null);
          toast.success('Template saved.');
          await load();
        })}>{templateEdit?.builtin?"Save a copy":"Save template"}</Button></DialogActions></Dialog>
    <Dialog open={!!detail} onClose={() => setDetail(null)} fullWidth maxWidth="lg"><DialogTitle>{detail?.campaign.name} · Recipients</DialogTitle><DialogContent><Stack direction="row" sx={{
          gap: 1,
          my: 1
        }}><TextField select size="small" label="Status" value={statusFilter} sx={{
            minWidth: 200
          }} onChange={e => {
            setStatusFilter(e.target.value);
            run(() => loadDetail(detail.campaign.id, 0, e.target.value));
          }}><MenuItem value="">All statuses</MenuItem>{['queued', 'sending', 'accepted', 'bounced', 'failed', 'uncertain', 'skipped'].map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}</TextField><Button onClick={() => run(() => loadDetail(detail.campaign.id, detailPage, statusFilter))} variant="outlined">Refresh status</Button></Stack><Alert severity="info">Accepted means the SMTP server accepted the email. Delivered requires a verified provider event. Uncertain attempts are not automatically retried, to prevent duplicate emails.</Alert><TableContainer><Table size="small"><TableHead><TableRow>{['Recipient', 'Status', 'Accepted', 'Delivered', 'Tracked open', 'Failure'].map(s => <TableCell key={s}>{s}</TableCell>)}</TableRow></TableHead><TableBody>{detail?.recipients.map(r => <TableRow key={r.id}><TableCell>{r.name}<br />{r.email}</TableCell><TableCell><Status value={r.status} /></TableCell>{['accepted_at', 'delivered_at', 'opened_at'].map(k => <TableCell key={k}>{r[k] ? new Date(r[k]).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata'
                  }) : '—'}</TableCell>)}<TableCell>{r.error_code || '—'}</TableCell></TableRow>)}</TableBody></Table></TableContainer><Pagination sx={{
          mt: 2
        }} count={Math.max(1, Math.ceil((detail?.total || 0) / 50))} page={detailPage + 1} onChange={(_, page) => run(() => loadDetail(detail.campaign.id, page - 1, statusFilter))} /></DialogContent><DialogActions><Button onClick={() => setDetail(null)} variant="outlined">Close</Button></DialogActions></Dialog>
    <Dialog open={!!delivery} onClose={() => !busy && setDelivery(null)} fullWidth><DialogTitle>Delivery tracking & sending limits</DialogTitle><DialogContent><Stack spacing={2} sx={{
          mt: 1
        }}><TextField label="Emails per minute" type="number" value={delivery?.per_minute || 10} onChange={e => setDelivery(d => ({
            ...d,
            per_minute: e.target.value
          }))} helperText="1–60 per company. Stay within your SMTP provider’s limits." /><Alert severity="info">For SMTP providers without event webhooks, delivery and bounce confirmation is unavailable. Accepted, failed and optional pixel opens still work. SendGrid SMTP can report signed delivery events.</Alert><TextField label="SendGrid event verification public key (optional)" multiline minRows={3} value={delivery?.sendgrid_public_key || ''} onChange={e => setDelivery(d => ({
            ...d,
            sendgrid_public_key: e.target.value
          }))} /><TextField label="SendGrid event webhook URL" value={`${window.location.origin}/api/announcements/public/sendgrid`} slotProps={{
            input: {
              readOnly: true
            }
          }} /><Typography color="text.secondary" sx={{
            fontSize: 13
          }}>Use your provider’s signed Event Webhook with Delivered, Bounce, Dropped, Spam Report and Unsubscribe events. The public verification key authenticates incoming events. Leaving it blank disables provider events.</Typography></Stack></DialogContent><DialogActions><Button onClick={() => setDelivery(null)} variant="outlined">Cancel</Button><Button variant="contained" disabled={busy} onClick={() => run(async () => {
          await api.put('/announcements/settings', delivery);
          setDelivery(null);
          toast.success('Delivery settings saved.');
          await load();
        })}>Save settings</Button></DialogActions></Dialog>
    <Dialog open={!!confirm} onClose={() => !busy && setConfirm(null)} fullWidth maxWidth="xs"><DialogTitle>Confirm action</DialogTitle><DialogContent>{confirm?.text}</DialogContent><DialogActions><Button disabled={busy} onClick={() => setConfirm(null)} variant="outlined">Back</Button><Button variant="contained" disabled={busy} onClick={() => confirm.execute()}>Confirm</Button></DialogActions></Dialog>
  </Box>;
}
