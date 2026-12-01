const palettes = {
  blue: { accent: '#1d4ed8', text: '#1e40af', badge: '#dbeafe', tint: '#f0f7ff', border: '#bfdbfe' },
  slate: { accent: '#475569', text: '#334155', badge: '#e2e8f0', tint: '#f5f7fa', border: '#cbd5e1' },
  green: { accent: '#15803d', text: '#166534', badge: '#dcfce7', tint: '#f0fdf4', border: '#bbf7d0' },
  indigo: { accent: '#4f46e5', text: '#3730a3', badge: '#e0e7ff', tint: '#f3f4ff', border: '#c7d2fe' },
  teal: { accent: '#0f766e', text: '#115e59', badge: '#ccfbf1', tint: '#f0fdfa', border: '#99f6e4' },
  amber: { accent: '#b45309', text: '#92400e', badge: '#fef3c7', tint: '#fffbeb', border: '#fde68a' },
  orange: { accent: '#c2410c', text: '#9a3412', badge: '#ffedd5', tint: '#fff7ed', border: '#fed7aa' },
  red: { accent: '#b91c1c', text: '#991b1b', badge: '#fee2e2', tint: '#fff5f5', border: '#fecaca' },
  won: { accent: '#15803d', text: '#ffffff', badge: '#166534', tint: '#f0fdf4', border: '#86efac' },
};

export function leadCardPalette(status) {
  const names = {
    'New Lead': 'blue', Contacted: 'slate', Qualified: 'green',
    'Site Survey Scheduled': 'indigo', 'Site Visit Scheduled': 'indigo',
    'Site Survey Done': 'teal', 'Survey Done': 'teal', 'Survey Completed': 'teal',
    'Quotation Sent': 'amber', Negotiation: 'orange', Won: 'won',
    'On Hold': 'slate', Lost: 'red', 'Not Interested': 'red', Invalid: 'slate',
  };
  return palettes[names[status] || 'slate'];
}
