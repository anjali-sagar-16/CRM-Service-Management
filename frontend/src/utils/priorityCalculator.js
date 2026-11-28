/**
 * Frontend Priority Calculation Matrix
 * Automatically maps business impact and operational urgency to ticket priority.
 */

export const IMPACT_OPTIONS = ['Low', 'Medium', 'High'];
export const URGENCY_OPTIONS = ['Low', 'Medium', 'High'];

export const PRIORITY_MATRIX = Object.freeze({
  High: {
    High: 'Critical',
    Medium: 'High',
    Low: 'Medium',
  },
  Medium: {
    High: 'High',
    Medium: 'Medium',
    Low: 'Low',
  },
  Low: {
    High: 'Medium',
    Medium: 'Low',
    Low: 'Low',
  },
});

export function calculatePriority(impact = 'Medium', urgency = 'Medium') {
  const normImpact = impact && PRIORITY_MATRIX[impact] ? impact : 'Medium';
  const normUrgency = urgency && PRIORITY_MATRIX[normImpact]?.[urgency] ? urgency : 'Medium';
  return PRIORITY_MATRIX[normImpact][normUrgency] || 'Medium';
}
