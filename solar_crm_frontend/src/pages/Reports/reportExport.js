export const csvCell = value => {
  let text=String(value ?? '');
  if(typeof value==='string' && /^[\s]*[=+@-]/.test(text))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
};
export const serializeCsv=(headers,rows,meta=[])=>'\uFEFF'+[...meta.map(([key,value])=>[key,value]),...(meta.length?[[]]:[]),headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');
export function downloadCsv(headers,rows,filename,options={}){
  const url=URL.createObjectURL(new Blob([serializeCsv(headers,rows,options.meta||[])],{type:'text/csv;charset=utf-8;'}));
  const link=document.createElement('a');link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export async function downloadExcel(sheets, filename) {
  const token = localStorage.getItem('token');
  const response = await fetch('/api/reports/exports/xlsx', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ sheets, filename: filename.endsWith('.xlsx') ? filename : `${filename}.xlsx` }) });
  if (!response.ok) throw new Error('Could not generate Excel report.');
  const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadReportPdf({ title, period, kpis = [], insights = [], detailHeaders = [], detailRows = [], definitions = [], chartData = [] }) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true });
  const margin = 14, pageW = 297, pageH = 210, contentW = pageW - margin * 2;
  const generated = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const money = value => typeof value === 'number' ? `₹${value.toLocaleString('en-IN')}` : String(value ?? '—');
  const addFooter = () => { pdf.setDrawColor(220); pdf.line(margin, pageH - 12, pageW - margin, pageH - 12); pdf.setFontSize(8); pdf.setTextColor(100); pdf.text('Solar CRM • Reports & Analytics', margin, pageH - 6); pdf.text(`Page ${pdf.getNumberOfPages()}`, pageW - margin, pageH - 6, { align: 'right' }); };
  const pageTitle = (label) => { pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18); pdf.setTextColor(15, 23, 42); pdf.text(label, margin, 20); pdf.setDrawColor(37, 99, 235); pdf.setLineWidth(1); pdf.line(margin, 25, pageW - margin, 25); };
  const drawTable = (headers, rows, startY) => {
    if (!headers.length) return startY;
    const widths = headers.map(() => contentW / headers.length);
    let y = startY;
    const rowHeight = 7;
    const header = () => { pdf.setFillColor(15, 23, 42); pdf.rect(margin, y, contentW, rowHeight, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(7.5); pdf.setTextColor(255); let x = margin; headers.forEach((h, i) => { pdf.text(String(h).slice(0, 28), x + 2, y + 4.7); x += widths[i]; }); y += rowHeight; };
    header();
    rows.forEach((row) => { if (y > pageH - 20) { addFooter(); pdf.addPage(); y = 18; pageTitle('Report detail (continued)'); header(); } pdf.setFillColor((Math.round((y - startY) / rowHeight) % 2) ? 248 : 255); pdf.rect(margin, y, contentW, rowHeight, 'F'); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.2); pdf.setTextColor(30, 41, 59); let x = margin; row.forEach((value, i) => { pdf.text(String(value ?? '—').slice(0, 34), x + 2, y + 4.7); x += widths[i]; }); pdf.setDrawColor(226); pdf.rect(margin, y, contentW, rowHeight); y += rowHeight; });
    return y;
  };
  const drawBarChart = (items, x, y, width, height, label) => {
    const values = items.map((item) => Math.max(0, Number(item[1]) || 0));
    const max = Math.max(1, ...values);
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(15, 23, 42); pdf.text(label, x, y);
    const baseY = y + height - 12, barW = Math.max(8, (width - 10) / Math.max(1, items.length) - 4);
    pdf.setDrawColor(180); pdf.line(x, baseY, x + width, baseY);
    items.forEach((item, index) => { const barH = (values[index] / max) * (height - 28); const bx = x + 6 + index * ((width - 10) / Math.max(1, items.length)); pdf.setFillColor(37, 99, 235); pdf.roundedRect(bx, baseY - barH, barW, barH, 1, 1, 'F'); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7); pdf.setTextColor(71, 85, 105); pdf.text(String(item[0]).slice(0, 13), bx + barW / 2, baseY + 7, { align: 'center' }); pdf.text(String(item[1] ?? 0), bx + barW / 2, baseY - barH - 2, { align: 'center' }); });
  };

  pdf.setFillColor(15, 23, 42); pdf.rect(0, 0, pageW, pageH, 'F');
  pdf.setTextColor(255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(30); pdf.text('Solar CRM', margin, 58);
  pdf.setFontSize(22); pdf.text(title, margin, 78); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(12); pdf.text(`Reporting period: ${period}`, margin, 94); pdf.text(`Generated: ${generated} (Asia/Kolkata)`, margin, 103); pdf.setFontSize(10); pdf.setTextColor(190, 205, 225); pdf.text('Management report pack', margin, 126); addFooter();

  pdf.addPage(); pageTitle('Executive summary'); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(71, 85, 105); pdf.text(`Period: ${period}`, margin, 34);
  const cardW = (contentW - 12) / Math.max(1, Math.min(4, kpis.length));
  kpis.slice(0, 8).forEach((item, index) => { const col = index % 4, row = Math.floor(index / 4); const x = margin + col * (cardW + 4), y = 44 + row * 31; pdf.setFillColor(241, 245, 249); pdf.roundedRect(x, y, cardW, 24, 3, 3, 'F'); pdf.setFontSize(8); pdf.setTextColor(71, 85, 105); pdf.text(String(item[0]).slice(0, 32), x + 5, y + 8); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.setTextColor(15, 23, 42); pdf.text(money(item[1]), x + 5, y + 18); pdf.setFont('helvetica', 'normal'); });
  let y = 115; if (chartData.length) { drawBarChart(chartData.slice(0, 8), margin, y, contentW, 48, 'KPI comparison'); y += 58; } pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.setTextColor(15, 23, 42); pdf.text('Insights & needs attention', margin, y); y += 8; pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(51, 65, 85); (insights.length ? insights : ['No attention items were returned for the selected filters.']).slice(0, 10).forEach((item) => { const lines = pdf.splitTextToSize(`• ${item}`, contentW); pdf.text(lines, margin, y); y += lines.length * 5 + 2; }); addFooter();

  pdf.addPage(); pageTitle('Definitions & data quality'); y = 36; pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(51, 65, 85); (definitions.length ? definitions : [['Filter scope', period], ['Detail rows', detailRows.length], ['Currency', 'Indian Rupees (₹)']]).forEach((item) => { pdf.setFont('helvetica', 'bold'); pdf.text(String(item[0]), margin, y); pdf.setFont('helvetica', 'normal'); pdf.text(String(item[1] ?? '—'), margin + 48, y); y += 7; }); addFooter();

  pdf.addPage(); pageTitle('Detailed records'); drawTable(detailHeaders, detailRows, 34); addFooter();
  await pdf.save(`${title.replaceAll(' ', '_')}_${new Date().toISOString().slice(0, 10)}.pdf`, { returnPromise: true });
}

export async function startBackgroundReportExport(type, onUpdate = () => {}) {
  const token = localStorage.getItem('token');
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const created = await fetch('/api/reports/exports', { method: 'POST', headers, body: JSON.stringify({ type }) });
  if (!created.ok) throw new Error('Could not start report export.');
  const { data: initial } = await created.json();
  let job = initial;
  while (job.status === 'queued' || job.status === 'running') {
    await new Promise((resolve) => setTimeout(resolve, 700));
    const response = await fetch(`/api/reports/exports/${job.id}`, { headers });
    if (!response.ok) throw new Error('Could not read export progress.');
    job = (await response.json()).data; onUpdate(job);
  }
  if (job.status === 'failed') throw new Error(job.error || 'Report export failed.');
  const file = await fetch(`/api/reports/exports/${job.id}/download`, { headers });
  if (!file.ok) throw new Error('Export completed but download failed.');
  const blob = await file.blob(); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `solar-crm-${job.type}-${job.id}.json`; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  return job;
}

export async function getBackgroundExportHistory() {
  const token = localStorage.getItem('token');
  const response = await fetch('/api/reports/exports', { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error('Could not load export history.');
  return (await response.json()).data || [];
}

export async function retryBackgroundReportExport(id) {
  const token = localStorage.getItem('token');
  const response = await fetch(`/api/reports/exports/${id}/retry`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || 'Could not retry export.');
  return payload.data;
}
