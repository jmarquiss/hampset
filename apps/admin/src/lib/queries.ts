import { api } from '@club/shared/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { AuditEntry } from '../../worker/schemas/audit.schema';
import type { Member } from '../../worker/schemas/member.schema';

export type { Member };
type MemberAction = Exclude<AuditEntry['action'], 'update-roles'>;
export type { AuditEntry, MemberAction };

/** Formats an ISO timestamp as a UK date, e.g. "17 Nov 2026". */
export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const useMembers = () =>
  useQuery({ queryFn: () => api<Member[]>('/members'), queryKey: ['members'] });

export const useAudit = () =>
  useQuery({ queryFn: () => api<AuditEntry[]>('/audit'), queryKey: ['audit'] });

/**
 * Applies an action to a member, then refreshes the member list and audit log, whether or not it
 * worked: a failure (say, another admin got there first) usually means the lists are stale.
 */
export function useMemberAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ action, id }: { action: MemberAction; id: string }) =>
      action === 'delete'
        ? api(`/members/${id}`, { method: 'DELETE' })
        : api(`/members/${id}/${action}`, { method: 'POST' }),
    onSettled: () =>
      Promise.all(
        ['members', 'audit'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      ),
  });
}

export function useMemberRoles() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, roles }: { id: string; roles: Member['roles'] }) =>
      api(`/members/${id}/roles`, { body: { roles }, method: 'PUT' }),
    onSettled: () =>
      Promise.all(
        ['members', 'audit'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      ),
  });
}
