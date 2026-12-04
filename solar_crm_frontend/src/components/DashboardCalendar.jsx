import { Box } from '@mui/material';
import CalendarWorkspace from '../pages/Calendar/CalendarWorkspace';

export default function DashboardCalendar() {
  return <Box data-dashboard-calendar sx={{ mb: 3, minWidth: 0 }}><CalendarWorkspace compact /></Box>;
}
