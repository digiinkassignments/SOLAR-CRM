import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Collapse, List, ListItemButton, ListItemIcon, ListItemText } from '@mui/material';
import { PeopleAltOutlined, PersonOutlined, HomeOutlined, StorefrontOutlined, FactoryOutlined, ExpandLess, ExpandMore } from '@mui/icons-material';

export default function CustomerNavigation({ user, prefix = '', navigate, collapsed, onNavigate }) {
  const location = useLocation();
  const base = `${prefix}/customers`;
  const active = location.pathname.replace(/^\/(manager|finance)(?=\/)/, '').startsWith(base);
  const [open, setOpen] = useState(active);
  useEffect(() => { if (active) setOpen(true); }, [active]);
  const params = new URLSearchParams(location.search);
  const admin = Number(user?.role_id) === 1;
  const items = [
    ...(admin ? [{ title: 'All Customers', query: 'scope=all', Icon: PeopleAltOutlined, selected: !params.get('requirement') && params.get('scope') !== 'mine' }] : []),
    { title: 'My Customers', query: 'scope=mine', Icon: PersonOutlined, selected: !params.get('requirement') && (params.get('scope') === 'mine' || (!admin && !params.get('scope'))) },
    ...[['Residential', HomeOutlined], ['Commercial', StorefrontOutlined], ['Industrial', FactoryOutlined]].map(([title, Icon]) => ({ title, Icon, query: `requirement=${title}`, selected: params.get('requirement') === title })),
  ];
  const go = (query) => { navigate(`${base}?${query}`); onNavigate?.(); };
  return <>
    <ListItemButton aria-label="Customers" aria-expanded={!collapsed && open} onClick={() => collapsed ? go(admin ? 'scope=all' : 'scope=mine') : setOpen(!open)} sx={{ minHeight: 44, borderRadius: 2, color: active ? 'primary.main' : '#64748B', bgcolor: active ? '#FFF1E8' : 'transparent' }}>
      <ListItemIcon sx={{ minWidth: 34, color: 'inherit' }}><PeopleAltOutlined /></ListItemIcon>
      {!collapsed && <><ListItemText primary="Customers" />{open ? <ExpandLess /> : <ExpandMore />}</>}
    </ListItemButton>
    {!collapsed && <Collapse in={open}><List disablePadding sx={{ py: .5 }}>{items.map(({ title, query, Icon, selected }) => <ListItemButton key={title} selected={active && selected} onClick={() => go(query)} sx={{ minHeight: 38, pl: 4, borderRadius: 1, color: '#64748B', '&.Mui-selected': { color: 'primary.main', bgcolor: '#FFF5EE' } }}>
      <ListItemIcon sx={{ minWidth: 28, color: 'inherit' }}><Icon sx={{ fontSize: 18 }} /></ListItemIcon><ListItemText primary={title} primaryTypographyProps={{ fontSize: '.8rem', fontWeight: active && selected ? 700 : 500 }} />
    </ListItemButton>)}</List></Collapse>}
  </>;
}
