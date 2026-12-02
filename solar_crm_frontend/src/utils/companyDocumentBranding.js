import {getSettings} from '../services/settingsService';
const value=v=>String(v??'').trim();
export const escapePrintText=v=>value(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function companyBranding(settings={}){
 const root=(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/api\/?$/,'');
 const file=value(settings.company_logo||settings.logo_url||settings.logo);let logo='';
 if(file){try{const u=new URL(file.startsWith('/')||/^https?:/i.test(file)?file:`${root}/uploads/company/${file}`,window.location.origin);if(['http:','https:'].includes(u.protocol))logo=u.href;}catch{/* Ignore invalid configured URLs. */}}
 return {name:value(settings.company_name)||'Company',address:[settings.address||settings.company_address,settings.city,settings.state,settings.pincode||settings.zip_code,settings.country].map(value).filter(Boolean).join(', '),phone:value(settings.company_phone||settings.phone),email:value(settings.company_email||settings.email),website:value(settings.website),gst:value(settings.gst_number),pan:value(settings.pan_number),logo};
}
export async function loadCompanyBranding(){const response=await getSettings();return response.data?.data||response.data||{};}
export function companyHeaderHtml(settings,{title='',showTax=true,logoSrc}={}){const c=companyBranding(settings),e=escapePrintText;if(/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(logoSrc||''))c.logo=logoSrc;return `<header class="crm-company-header"><div class="crm-brand-identity">${c.logo?`<img src="${e(c.logo)}" alt="Company logo" onerror="this.style.display='none'"/>`:''}<div><strong>${e(c.name)}</strong>${c.address?`<div>${e(c.address)}</div>`:''}<div>${[c.phone,c.email,c.website].filter(Boolean).map(e).join(' | ')}</div>${showTax?`<div>${[c.gst&&'GSTIN: '+c.gst,c.pan&&'PAN: '+c.pan].filter(Boolean).map(e).join(' | ')}</div>`:''}</div></div>${title?`<div class="crm-document-title">${e(title)}</div>`:''}</header>`;}
export function companyFooterHtml(settings,{reference=''}={}){const c=companyBranding(settings),e=escapePrintText;return `<footer class="crm-company-footer"><strong>${e(c.name)}</strong><span>${[c.website,c.phone,c.email].filter(Boolean).map(e).join(' | ')}</span>${reference?`<span>${e(reference)}</span>`:''}</footer>`;}
export const companyPrintCss=`.crm-company-header{padding:0 0 12px;border-bottom:2px solid #C2410C;color:#111827;text-align:left;font:11px Arial,sans-serif}.crm-brand-identity{display:flex;gap:14px;align-items:center}.crm-brand-identity img{width:85px;height:55px;object-fit:contain;flex-shrink:0}.crm-brand-identity strong{font-size:20px;display:block;margin-bottom:5px}.crm-brand-identity div div{line-height:1.6;overflow-wrap:anywhere}.crm-document-title{font-size:11px;font-weight:bold;text-transform:uppercase;letter-spacing:1px;margin-top:10px}.crm-company-footer{border-top:1px solid #CBD5E1;margin-top:12px;padding:8px 0;color:#475569;font:9px Arial,sans-serif;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}.crm-print-shell{width:100%;border-collapse:collapse}.crm-print-shell>thead{display:table-header-group}.crm-print-shell>tfoot{display:table-footer-group}.crm-print-shell>thead>tr>td,.crm-print-shell>tbody>tr>td,.crm-print-shell>tfoot>tr>td{padding:0!important;border:0!important;background:white!important}.crm-print-content{padding-top:14px}.crm-print-shell>tbody>tr{background:white!important}@media print{.crm-company-header,.crm-company-footer{break-inside:avoid}img{print-color-adjust:exact}}`;
export function brandPrintHtml(html,settings,options={}){
 const parsed=new DOMParser().parseFromString(html,'text/html');
 parsed.querySelectorAll('.header-table,.footer-box,.header,.footer').forEach(n=>n.remove());
 parsed.querySelectorAll('script').forEach(n=>n.remove());
 const content=parsed.body.innerHTML;
 parsed.body.innerHTML=`<table class="crm-print-shell"><thead><tr><td>${companyHeaderHtml(settings,options)}</td></tr></thead><tfoot><tr><td>${companyFooterHtml(settings)}</td></tr></tfoot><tbody><tr><td><main class="crm-print-content">${content}</main></td></tr></tbody></table>`;
 const style=parsed.createElement('style');style.textContent=companyPrintCss;parsed.head.appendChild(style);
 const script=parsed.createElement('script');script.textContent=`window.onload=async function(){await Promise.all(Array.from(document.images).map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.onload=img.onerror=resolve;setTimeout(resolve,5000)})));if(document.fonts)await document.fonts.ready;window.print();};`;parsed.body.appendChild(script);
 return '<!doctype html>'+parsed.documentElement.outerHTML;
}
const pdfText=v=>value(v).replace(/[\u2013\u2014]/g,'-').replace(/\u20b9/g,'Rs. ');
export function drawCompanyPdfHeader(pdf,settings,{logoSrc,x=15,y=15,width=106,showTax=true,compact=false}={}){
 const c=companyBranding(settings);let top=y;
 if(logoSrc){try{const image=pdf.getImageProperties(logoSrc),scale=Math.min(35/image.width,(compact?10:16)/image.height);pdf.addImage(logoSrc,image.fileType,x,top,image.width*scale,image.height*scale);top+=image.height*scale+2;}catch{/* Text identity remains available if logo fails. */}}
 pdf.setTextColor(25);pdf.setFont('helvetica','bold');pdf.setFontSize(compact?10:16);
 const name=pdf.splitTextToSize(pdfText(c.name),width);pdf.text(name,x,top,{baseline:'top'});top+=name.length*(compact?4:6)+2;
 pdf.setFont('helvetica','normal');pdf.setFontSize(compact?7:8);
 const details=[c.address,[c.phone,c.email].filter(Boolean).join(' | '),c.website,...(showTax?[c.gst&&'GSTIN: '+c.gst,c.pan&&'PAN: '+c.pan]:[])].filter(Boolean);
 details.forEach(v=>{const lines=pdf.splitTextToSize(pdfText(v),width);pdf.text(lines,x,top,{baseline:'top'});top+=lines.length*3.7;});return top;
}
export function drawCompanyPdfFooter(pdf,settings,{reference='',page,total,x=15}={}){
 const c=companyBranding(settings),w=pdf.internal.pageSize.getWidth(),h=pdf.internal.pageSize.getHeight();pdf.setDrawColor(203,213,225);pdf.setLineWidth(.2);pdf.line(x,h-17,w-x,h-17);pdf.setFont('helvetica','normal');pdf.setFontSize(7);pdf.setTextColor(80);
 const lines=pdf.splitTextToSize(pdfText([c.name,c.website,c.phone,c.email].filter(Boolean).join(' | ')),w-2*x-48).slice(0,2);pdf.text(lines,x,h-13);pdf.text(pdfText([reference,`Page ${page} of ${total}`].filter(Boolean).join(' | ')),w-x,h-13,{align:'right'});
}
export async function companyLogoData(settings){const src=companyBranding(settings).logo;if(!src)return null;try{return await new Promise(resolve=>{const img=new Image();img.crossOrigin='anonymous';const timer=setTimeout(()=>resolve(null),5000);img.onload=()=>{clearTimeout(timer);try{const canvas=document.createElement('canvas');const scale=Math.min(1,600/img.naturalWidth,300/img.naturalHeight);canvas.width=Math.max(1,img.naturalWidth*scale);canvas.height=Math.max(1,img.naturalHeight*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/png'));}catch{resolve(null)}};img.onerror=()=>{clearTimeout(timer);resolve(null)};img.src=src;});}catch{return null}}
