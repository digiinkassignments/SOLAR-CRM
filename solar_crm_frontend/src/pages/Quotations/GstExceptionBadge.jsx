import { Chip, Tooltip } from '@mui/material';

export default function GstExceptionBadge({ quotation }) {
  if (!Number(quotation.gst_exception)) return null;
  return <Tooltip title={quotation.gst_override_reason || 'Super Admin GST exception recorded.'}>
    <Chip label="GST exception" color="warning" size="small" sx={{ m: .5, fontWeight: 700 }} />
  </Tooltip>;
}
