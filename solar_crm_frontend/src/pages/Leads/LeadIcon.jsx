import { PersonOutlined as PersonOutline, EmailOutlined, Tag, Event, Schedule, Engineering, AssignmentInd, PersonAddAlt, Notes, PhoneOutlined, LocationOnOutlined, SourceOutlined, History, SolarPower, FlagOutlined, CheckCircleOutlined as CheckCircleOutline, VerifiedOutlined, DescriptionOutlined, HandshakeOutlined, EmojiEventsOutlined, WarningAmber, NotificationsActiveOutlined, WhatsApp, ArrowForward, MoreTime } from '@mui/icons-material';

const icons = {
  email: EmailOutlined, 'alternate phone': PhoneOutlined, 'survey status': Engineering, 'survey date': Event, 'last activity': History, 'quote status': DescriptionOutlined, project: SolarPower,
  name: PersonOutline, id: Tag, 'next step': ArrowForward, when: Event,
  engineer: Engineering, 'scheduled by': AssignmentInd, 'scheduled on': Schedule,
  instructions: Notes, phone: PhoneOutlined, location: LocationOnOutlined,
  source: SourceOutlined, 'assigned to': AssignmentInd, 'added by': PersonAddAlt,
  'next follow-up': MoreTime, latest: History, activity: History,
  requirement: SolarPower, call: PhoneOutlined, whatsapp: WhatsApp,
  new: PersonAddAlt, 'new lead': PersonAddAlt, contacted: PhoneOutlined,
  qualified: VerifiedOutlined, 'survey scheduled': Event, 'site survey scheduled': Event,
  'site survey': Event, survey: Event, 'survey done': CheckCircleOutline,
  'site survey done': CheckCircleOutline, quotation: DescriptionOutlined,
  'quotation sent': DescriptionOutlined, negotiation: HandshakeOutlined, won: EmojiEventsOutlined,
  'sent on': Schedule, 'valid until': Event, 'closed on': Event, 'revisit date': Event,
  result: CheckCircleOutline, capacity: SolarPower,
};
export default function LeadIcon({ name = '', size = 16, sx, ...props }) {
  const key = String(name).toLowerCase();
  const Icon = icons[key] || (/overdue|missed|not marked|lost|invalid|duplicate/.test(key) ? WarningAmber : /follow|contact|unassigned|alert/.test(key) ? NotificationsActiveOutlined : FlagOutlined);
  return <Icon aria-hidden="true" sx={{ fontSize: size, flexShrink: 0, verticalAlign: 'middle', color: 'inherit', ...sx }} {...props} />;
}
