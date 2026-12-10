import PersonAddOutlined from '@mui/icons-material/PersonAddOutlined';
import FormatListBulletedOutlined from '@mui/icons-material/FormatListBulletedOutlined';
import PersonOutlineOutlined from '@mui/icons-material/PersonOutlineOutlined';
import EventNoteOutlined from '@mui/icons-material/EventNoteOutlined';
import EventAvailableOutlined from '@mui/icons-material/EventAvailableOutlined';
import ErrorOutlineOutlined from '@mui/icons-material/ErrorOutlineOutlined';
import PersonOffOutlined from '@mui/icons-material/PersonOffOutlined';
import CampaignOutlined from '@mui/icons-material/CampaignOutlined';
import CakeOutlined from '@mui/icons-material/CakeOutlined';
export function leadNavigation(userId, prefix = '', roleId = 1) {
  const base = `${prefix}/leads`;
  return [
    {title:'Add Lead', Icon:PersonAddOutlined, path:`${base}?create=true`},
    ...(Number(roleId)===1?[{title:'All Leads', Icon:FormatListBulletedOutlined, path:base}]:Number(roleId)===2?[{title:'Team Leads',Icon:FormatListBulletedOutlined,path:base}]:[]),
    {title:'Meta Ads Leads', Icon:CampaignOutlined, path:`${base}?lead_source=Meta%20Ads`},
    {title:'Your Leads', Icon:PersonOutlineOutlined, path:Number(roleId)===1?`${base}?scope=mine`:`${base}?assigned_to=${encodeURIComponent(userId || '')}`},
    {title:"Today's Follow-up", Icon:EventNoteOutlined, path:`${base}/today-followups`},
    {title:'All Follow-ups', Icon:EventAvailableOutlined, path:`${base}/today-followups?filter=all`},
    {title:'Overdue Follow-ups', Icon:ErrorOutlineOutlined, path:`${base}/today-followups?filter=overdue`},
    {title:'Inactive Leads', Icon:PersonOffOutlined, path:`${base}?status_group=inactive`},
    {title:"Today's Birthdays", Icon:CakeOutlined, path:`${base}/birthdays`},
  ];
}
export function leadNavigationActive(location, path) {
  const target = new URL(path, 'https://crm.local');
  if (location.pathname !== target.pathname) return false;
  const current = new URLSearchParams(location.search);
  const keys = ['create', 'assigned_to', 'status_group', 'filter', 'scope', 'lead_source'];
  return keys.every(key => (current.get(key) || '') === (target.searchParams.get(key) || ''));
}
