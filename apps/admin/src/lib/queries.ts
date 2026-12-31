import { api } from '@club/shared/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { AuditEntry } from '../../worker/schemas/audit.schema';
import type {
  Member,
  MemberAction as MemberStatusAction,
} from '../../worker/schemas/member.schema';

export type { Member };
type MemberAction = 'delete' | MemberStatusAction;
export type { AuditEntry, MemberAction };

/** Formats an ISO timestamp as a full UK date and time. */
export const formatDate = (iso: string) => new Date(iso).toLocaleString('en-GB');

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

/** Persists member roles and the approval reminder email preference together. */
export function useMemberSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...settings
    }: { id: string } & Partial<Pick<Member, 'adminEmails' | 'roles'>>) =>
      api(`/members/${id}`, { body: settings, method: 'PATCH' }),
    onSettled: () =>
      Promise.all(
        ['members', 'audit'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      ),
  });
}
