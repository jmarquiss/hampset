import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AuditList, formatAuditValue } from './AuditList';

it.each([
  { expected: 'On', value: true },
  { expected: 'Off', value: false },
  { expected: 'pending', value: 'pending' },
  { expected: 'coach, captain', value: ['coach', 'captain'] },
  { expected: 'No roles', value: [] },
])('formats audit value $value', ({ expected, value }) => {
  expect(formatAuditValue(value)).toBe(expected);
});

const state = vi.hoisted(() => ({
  action: 'update-roles',
  changes: null as
    | { after: boolean | string[]; before: boolean | string[]; field: 'adminEmails' | 'roles' }[]
    | null,
}));
vi.mock('../lib/queries', () => ({
  formatDate: () => '29 Nov 2026',
  useAudit: () => ({
    data: [
      {
        action: state.action,
        actorEmail: 'admin@example.com',
        changes: state.changes,
        createdAt: '2026-11-29T12:34:56Z',
        id: 42,
        targetEmail: 'member@example.com',
        targetUserId: 'member-123',
      },
    ],
    error: null,
    isLoading: false,
  }),
}));

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.removeAttribute('open');
    },
  });
});
afterEach(cleanup);

it('opens the full entry with before and after roles, then closes it', () => {
  state.changes = [{ after: ['coach'], before: [], field: 'roles' }];
  render(<AuditList />);
  fireEvent.click(screen.getByRole('button', { name: /View updated roles details/ }));
  expect(screen.getByRole('dialog').textContent).toContain('member-123');
  expect(screen.getByRole('dialog').textContent).toContain('admin@example.com');
  expect(screen.getByRole('columnheader', { name: 'Before' })).toBeTruthy();
  expect(screen.getByRole('columnheader', { name: 'After' })).toBeTruthy();
  expect(screen.getByText('No roles')).toBeTruthy();
  expect(screen.getByText('coach')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('explains missing change details on older entries', () => {
  state.changes = null;
  render(<AuditList />);
  fireEvent.click(screen.getByRole('button', { name: /View updated roles details/ }));
  expect(screen.getByText('Change details were not recorded for this entry.')).toBeTruthy();
});

it('shows the approval reminder preference in member settings activity', () => {
  state.action = 'update-settings';
  state.changes = [{ after: true, before: false, field: 'adminEmails' }];
  render(<AuditList />);
  fireEvent.click(screen.getByRole('button', { name: /View updated member settings details/ }));
  expect(screen.getByRole('columnheader', { name: 'Field' })).toBeTruthy();
  expect(screen.getByText('Receive admin emails')).toBeTruthy();
  expect(screen.getByText('Off')).toBeTruthy();
  expect(screen.getByText('On')).toBeTruthy();
});
