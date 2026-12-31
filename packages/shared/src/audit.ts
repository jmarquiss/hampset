/** Formats a before/after audit value for display in the admin activity details. */
export function formatAuditValue(value: boolean | string | string[]): string {
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  return Array.isArray(value) ? value.join(', ') || 'No roles' : value;
}
