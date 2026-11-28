/**
 * Advanced Priority Management Matrix
 * Calculates service request priority from business impact and operational urgency.
 *
 * Matrix Rules:
 * | Impact | Urgency | Priority |
 * | High   | High    | Critical |
 * | High   | Medium  | High     |
 * | High   | Low     | Medium   |
 * | Medium | High    | High     |
 * | Medium | Medium  | Medium   |
 * | Medium | Low     | Low      |
 * | Low    | High    | Medium   |
 * | Low    | Medium  | Low      |
 * | Low    | Low     | Low      |
 */

export const ALLOWED_IMPACTS = ['Low', 'Medium', 'High'];
export const ALLOWED_URGENCIES = ['Low', 'Medium', 'High'];
export const ALLOWED_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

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

/**
 * Normalizes input casing (e.g. "high" -> "High")
 */
function normalizeLevel(val, fallback = 'Medium') {
  if (typeof val !== 'string' || val.trim().length === 0) return fallback;
  const clean = val.trim();
  const titleCased = clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
  return ALLOWED_IMPACTS.includes(titleCased) ? titleCased : fallback;
}

/**
 * Calculate derived priority from impact and urgency.
 * Always returns one of: 'Low', 'Medium', 'High', 'Critical'.
 *
 * @param {string} impact - 'Low', 'Medium', or 'High'
 * @param {string} urgency - 'Low', 'Medium', or 'High'
 * @returns {string} - 'Low', 'Medium', 'High', or 'Critical'
 */
export function calculatePriority(impact, urgency) {
  const normImpact = normalizeLevel(impact, 'Medium');
  const normUrgency = normalizeLevel(urgency, 'Medium');
  return PRIORITY_MATRIX[normImpact]?.[normUrgency] || 'Medium';
}

/**
 * Reverse mapping for backward-compatibility with legacy payloads
 * that supply only priority without impact or urgency.
 *
 * @param {string} priority - 'Low', 'Medium', 'High', or 'Critical'
 * @returns {{ impact: string, urgency: string }}
 */
export function inferImpactUrgency(priority) {
  switch (priority) {
    case 'Critical':
      return { impact: 'High', urgency: 'High' };
    case 'High':
      return { impact: 'High', urgency: 'Medium' };
    case 'Low':
      return { impact: 'Low', urgency: 'Low' };
    case 'Medium':
    default:
      return { impact: 'Medium', urgency: 'Medium' };
  }
}
