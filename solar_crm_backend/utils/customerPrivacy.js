// Read-only customer access does not grant identity/banking document access.
function mask(value) {
  if (!value || typeof value !== 'object') return value;
  const sensitiveDocument = /aadhaar|aadhar|bank|passbook|cancelled.cheque/i.test(String(value.document_type || value.doc_type || ''));
  for (const key of Object.keys(value)) {
    if (/bank_account|account_number|account_no|bank_ifsc|ifsc_code|aadhaar|aadhar|signature_data/i.test(key) || (sensitiveDocument && /file|url|path|number/i.test(key))) value[key] = null;
    else if (value[key] && typeof value[key] === 'object') mask(value[key]);
    else if (typeof value[key] === 'string' && /^[\[{]/.test(value[key])) {
      try { const parsed = JSON.parse(value[key]); if (parsed && typeof parsed === 'object') value[key] = JSON.stringify(mask(parsed)); } catch {}
    }
  }
  return value;
}
module.exports = { mask };
