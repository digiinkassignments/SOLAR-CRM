import { useEffect, useState } from 'react';
import { Box, CircularProgress, Paper, Typography } from '@mui/material';
import { getInvoiceTitle, invoiceLogoAsPng } from './invoiceDocumentHelpers';

// Preview, print and download all use the same saved-document PDF renderer.
export default function SolarInvoiceDocument({ invoice, logoSrc }) {
  const [preview, setPreview] = useState({ url: '', error: '' });
  useEffect(() => {
    let disposed = false, objectUrl = '';
    setPreview({ url: '', error: '' });
    (async () => {
      try {
        const [{ createSolarInvoicePdf }, logo] = await Promise.all([
          import('./solarInvoicePdf'), invoiceLogoAsPng(logoSrc),
        ]);
        if (disposed) return;
        const pdf = createSolarInvoicePdf({ invoice, logoSrc: logo });
        objectUrl = URL.createObjectURL(pdf.output('blob'));
        setPreview({ url: objectUrl, error: '' });
      } catch (error) {
        if (!disposed) setPreview({ url: '', error: 'Invoice preview could not be prepared. Please retry Download PDF.' });
      }
    })();
    return () => { disposed = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [invoice, logoSrc]);
  return <Paper id="printable-tax-invoice" elevation={0} sx={{ width:'100%',maxWidth:980,mx:'auto',p:{xs:0,sm:1},bgcolor:'#E5E7EB',border:'1px solid #D1D5DB',borderRadius:0,boxSizing:'border-box' }}>
    {preview.error ? <Typography color="error" sx={{p:3}}>{preview.error}</Typography> : preview.url ?
      <Box component="iframe" title={`${getInvoiceTitle(invoice)} ${invoice.invoice_number || 'preview'}`} src={`${preview.url}#view=FitH&toolbar=1&navpanes=0`} sx={{display:'block',width:'100%',height:{xs:'72vh',md:1120},border:0,bgcolor:'#fff'}}/> :
      <Box sx={{minHeight:480,display:'grid',placeItems:'center'}}><Box sx={{textAlign:'center'}}><CircularProgress size={32}/><Typography sx={{mt:1.5,color:'text.secondary'}}>Preparing invoice preview...</Typography></Box></Box>}
  </Paper>;
}
