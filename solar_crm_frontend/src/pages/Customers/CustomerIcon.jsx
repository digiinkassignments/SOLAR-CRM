import {
  PhoneOutlined, PhoneForwardedOutlined, EmailOutlined, LocationOnOutlined,
  AssignmentIndOutlined, SourceOutlined, SupervisorAccountOutlined,
  ReceiptLongOutlined, PaymentsOutlined, EventBusyOutlined, PersonAddAltOutlined,
  UpdateOutlined, BadgeOutlined, HomeWorkOutlined, MarkunreadMailboxOutlined,
  EventAvailableOutlined, HistoryOutlined, HourglassBottomOutlined,
  AccountBalanceOutlined, PriceCheckOutlined, CurrencyExchangeOutlined,
  SolarPowerOutlined, ChecklistOutlined, AccountTreeOutlined,
  DescriptionOutlined, VisibilityOutlined, AddCommentOutlined, CheckCircleOutlined,
  DeleteOutlineOutlined, MoreHorizOutlined,
} from '@mui/icons-material';
const fields = {
  'Phone': [PhoneOutlined, '#0F766E'], 'Alternate phone': [PhoneForwardedOutlined, '#0F766E'],
  'Email': [EmailOutlined, '#6366F1'], 'Location': [LocationOnOutlined, '#64748B'],
  'Assigned to': [AssignmentIndOutlined, '#475569'], 'Source': [SourceOutlined, '#0F766E'],
  'Collection owner': [SupervisorAccountOutlined, '#475569'],
  'Contract total': [ReceiptLongOutlined, '#0369A1'], 'Received': [PaymentsOutlined, '#15803D'],
  'Next due': [EventBusyOutlined, '#B45309'], 'Created date': [PersonAddAltOutlined, '#64748B'],
  'Updated date': [UpdateOutlined, '#64748B'], 'Lead ID': [BadgeOutlined, '#6366F1'],
  'Address': [HomeWorkOutlined, '#64748B'], 'Pincode': [MarkunreadMailboxOutlined, '#64748B'],
  'Promised date': [EventAvailableOutlined, '#0369A1'], 'Last follow-up': [HistoryOutlined, '#64748B'],
  'Days overdue': [HourglassBottomOutlined, '#B45309'],
  'Loan sanctioned': [AccountBalanceOutlined, '#6366F1'], 'Loan disbursed': [PriceCheckOutlined, '#15803D'],
  'Refund due': [CurrencyExchangeOutlined, '#7C3AED'], 'Projects': [SolarPowerOutlined, '#0369A1'],
  'Follow-up status': [ChecklistOutlined, '#64748B'], 'Project stage': [AccountTreeOutlined, '#0F766E'],
  'Breakdown': [ReceiptLongOutlined, '#1D4ED8'], 'Breakdown / history': [HistoryOutlined, '#1D4ED8'],
  'Add note': [AddCommentOutlined, '#6D28D9'], 'Promise date': [EventAvailableOutlined, '#0369A1'],
  'Done': [CheckCircleOutlined, '#15803D'], 'Record payment / refund': [PaymentsOutlined, '#15803D'],
  'View': [VisibilityOutlined, '#475569'], 'View customer': [VisibilityOutlined, '#475569'],
  'Notes': [DescriptionOutlined, '#64748B'], 'Latest follow-up note': [AddCommentOutlined, '#6D28D9'],
  'Delete customer': [DeleteOutlineOutlined, '#DC2626'],
};
export default function CustomerIcon({name, size = 17}) {
  const [Icon,color] = fields[name] || [MoreHorizOutlined, '#64748B'];
  return <Icon aria-hidden="true" sx={{ fontSize: size, color, flexShrink: 0, verticalAlign: 'middle' }} />;
}
