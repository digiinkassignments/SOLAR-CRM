export function stockReferenceFields(type, reference) {
  return {
    customer: ['PROJECT', 'LEAD'].includes(reference) || (type === 'IN' && reference === 'RETURN'),
    vendor: type === 'IN' && reference === 'PURCHASE',
  };
}
export function clearStockReferenceFields(form, type) {
  const fields = stockReferenceFields(type, form.reference_type);
  return {...form,
    ...(!fields.customer ? {customer_id: null, selected_customer: null, reference_number: '', reference_id: null} : {}),
    ...(!fields.vendor ? {vendor_name: '', vendor_invoice: ''} : {}),
  };
}
