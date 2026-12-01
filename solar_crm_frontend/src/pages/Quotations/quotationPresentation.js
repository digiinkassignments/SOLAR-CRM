// Saved GST treatment is authoritative, including approved exceptions and legacy records.
export const quotationHasGst = q => q?.gst_mode !== 'none' && ![false, 0, '0'].includes(q?.gst_applicable);
export const quotationPayable = q => Number(q?.total_amount ?? q?.net_payable_amount ?? 0);
