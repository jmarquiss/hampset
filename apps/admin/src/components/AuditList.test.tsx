import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AuditList } from './AuditList';

const state = vi.hoisted(() => ({
  changes: null as { after: string[]; before: string[]; field: 'roles' }[] | null,
}));
vi.mock('../lib/queries', () => ({
  formatDate: () => '29 Nov 2026',
  useAudit: () => ({
    data: [
      {
        action: 'update-roles',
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
