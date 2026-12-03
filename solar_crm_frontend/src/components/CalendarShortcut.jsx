import { IconButton, Tooltip } from '@mui/material';
import CalendarMonthOutlined from '@mui/icons-material/CalendarMonthOutlined';
import { useNavigate } from 'react-router-dom';
export default function CalendarShortcut() {
  const navigate = useNavigate();
  return (
    <Tooltip title="Open calendar">
      <IconButton
        aria-label="Open calendar"
        onClick={() => navigate('/calendar')}
        sx={{ border: '1px solid #E2E8F0', borderRadius: 2, color: '#64748B' }}
      >
        <CalendarMonthOutlined fontSize="small" />
      </IconButton>
    </Tooltip>
  );
}
