import { describe, expect, it } from 'vitest';

import { formatAuditValue } from './audit';

describe('formatAuditValue', () => {
  it.each([
    { expected: 'On', value: true },
    { expected: 'Off', value: false },
    { expected: 'pending', value: 'pending' },
    { expected: 'coach, captain', value: ['coach', 'captain'] },
    { expected: 'No roles', value: [] },
  ])('formats $value for display', ({ expected, value }) => {
    expect(formatAuditValue(value)).toBe(expected);
  });
});
