import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Collapse, List, ListItem, ListItemButton, ListItemIcon, ListItemText } from '@mui/material';
import { PeopleAltOutlined, PersonOutlined, HomeOutlined, StorefrontOutlined, FactoryOutlined, ExpandLess, ExpandMore } from '@mui/icons-material';

export default function CustomerNavigation({ user, prefix = '', navigate, collapsed, onNavigate }) {
  const location = useLocation();
  const base = `${prefix}/customers`;
  const active = location.pathname.replace(/^\/(manager|finance)(?=\/)/, '').startsWith(base);
  const [open, setOpen] = useState(active);
  useEffect(() => { if (active) setOpen(true); }, [active]);
  const params = new URLSearchParams(location.search);
  const admin = Number(user?.role_id) === 1;
  const manager = Number(user?.role_id) === 2;
  const items = [
    ...(manager ? [{ title: 'Team Customers', query: 'scope=team', Icon: PeopleAltOutlined, selected: !params.get('requirement') && params.get('scope') !== 'mine' }] : []),
    ...(admin ? [{ title: 'All Customers', query: 'scope=all', Icon: PeopleAltOutlined, selected: !params.get('requirement') && params.get('scope') !== 'mine' }] : []),
    { title: 'My Customers', query: 'scope=mine', Icon: PersonOutlined, selected: !params.get('requirement') && (params.get('scope') === 'mine' || (!admin && !manager && !params.get('scope'))) },
    ...[['Residential', HomeOutlined], ['Commercial', StorefrontOutlined], ['Industrial', FactoryOutlined]].map(([title, Icon]) => ({ title, Icon, query: `requirement=${title}`, selected: params.get('requirement') === title })),
  ];
  const go = (query) => { navigate(`${base}?${query}`); onNavigate?.(); };
  return <ListItem disablePadding sx={{ mb: .5, display: "block" }}>
    <ListItemButton aria-label="Customers" aria-expanded={!collapsed && open} onClick={() => collapsed ? go(admin ? 'scope=all' : manager ? 'scope=team' : 'scope=mine') : setOpen(!open)} sx={{ minHeight: 44, borderRadius: '12px', px: collapsed ? 1 : 1.8, justifyContent: collapsed ? 'center' : 'flex-start', borderLeft: collapsed ? 'none' : active ? '4px solid #C2410C' : '4px solid transparent', color: active ? 'primary.main' : '#64748B', bgcolor: active ? 'rgba(234,88,12,0.12)' : 'transparent', '&:hover': { bgcolor: active ? 'rgba(234,88,12,0.18)' : '#F8FAFC' } }}>
      <ListItemIcon sx={{ minWidth: collapsed ? 0 : 36, justifyContent: 'center', color: 'inherit' }}><PeopleAltOutlined /></ListItemIcon>
      {!collapsed && <><ListItemText primary="Customers" primaryTypographyProps={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontSize: ".88rem", fontWeight: active ? 600 : 500, whiteSpace: "nowrap" }} />{open ? <ExpandLess sx={{ fontSize: 18 }} /> : <ExpandMore sx={{ fontSize: 18 }} />}</>}
    </ListItemButton>
    {!collapsed && <Collapse in={open}><List disablePadding sx={{ py: .5 }}>{items.map(({ title, query, Icon, selected }) => <ListItemButton key={title} selected={active && selected} onClick={() => go(query)} sx={{ minHeight: 36, pl: 4.2, pr: 1.5, mb: .3, borderRadius: '6px', borderLeft: active && selected ? '2px solid #C2410C' : '2px solid #E9EDF5', color: '#64748B', '&.Mui-selected': { color: 'primary.main', bgcolor: '#FFF5EE' } }}>
      <ListItemIcon sx={{ minWidth: 28, color: 'inherit' }}><Icon sx={{ fontSize: 18 }} /></ListItemIcon><ListItemText primary={title} primaryTypographyProps={{ fontSize: '.8rem', fontWeight: active && selected ? 700 : 500 }} />
    </ListItemButton>)}</List></Collapse>}
  </ListItem>;
}
