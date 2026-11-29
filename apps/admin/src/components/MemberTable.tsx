import {
  Button,
  Card,
  DataTable,
  ErrorText,
  IconButton,
  Loading,
  Tabs,
  type Column,
} from '@club/shared/ui';
import { Ban, Pencil } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import {
  formatDate,
  useMemberAction,
  useMembers,
  type Member,
  type MemberAction,
} from '../lib/queries';
import { MemberModal } from './MemberModal';

const statusTabs: { empty: string; label: ReactNode; status: Member['status'] }[] = [
  {
    empty: 'Nobody is waiting. People appear here after they sign in to the members app.',
    label: (
      <>
        Waiting<span className="max-sm:hidden"> for approval</span>
      </>
    ),
    status: 'pending',
  },
  { empty: 'No members yet.', label: 'Members', status: 'active' },
  { empty: 'No disabled members.', label: 'Disabled', status: 'disabled' },
];

/**
 * Every member in one table, with a tab per status (waiting for approval first) showing how many
 * are in each, and the buttons that apply to each member.
 */
export function MemberTable() {
  const { data, error, isLoading } = useMembers();
  const change = useMemberAction();

  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const busy = change.isPending;

  const buttons = (member: Member) => {
    const act = (action: MemberAction, confirmMessage?: string) => () => {
      if (
        !confirmMessage ||
        window.confirm(`${confirmMessage} ${member.name} (${member.email})?`)
      ) {
        change.mutate({ action, id: member.id });
      }
    };
    switch (member.status) {
      case 'pending':
        return (
          <>
            <Button size="sm" onClick={act('approve')}>
              Approve
            </Button>
            <Button size="sm" variant="danger" onClick={act('disable', 'Reject')}>
              Reject
            </Button>
          </>
        );
      case 'active':
        return (
          <IconButton
            icon={Ban}
            label={`Disable access for ${member.email}`}
            title="Disable access"
            tone="danger"
            onClick={act('disable', 'Remove access for')}
          />
        );
      case 'disabled':
        return (
          <>
            <Button size="sm" variant="secondary" onClick={act('enable')}>
              Enable
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={act('delete', "They'll be able to sign up again. Permanently delete")}
            >
              Delete
            </Button>
          </>
        );
    }
  };

  const columns: Column<Member>[] = [
    {
      // Email first: names come from Google and anyone can choose any name.
      cell: (member) => (
        <div>
          <p className="font-semibold wrap-anywhere">{member.email}</p>
          <p className="wrap-anywhere text-muted">{member.name}</p>
        </div>
      ),
      className: 'max-md:self-center',
      header: 'Member',
      hideStackedLabel: true,
    },
    {
      cell: (member) => (member.roles.length ? member.roles.join(', ') : 'No roles'),
      header: 'Roles',
      hideOnMobile: true,
    },
    {
      cell: (m) => formatDate(m.createdAt),
      className: 'md:whitespace-nowrap',
      header: 'Signed up',
      hideOnMobile: true,
    },
    {
      cell: (member) => (
        <fieldset disabled={busy} className="flex flex-wrap justify-end">
          <IconButton
            icon={Pencil}
            label={`Edit ${member.email}`}
            title="Edit member"
            onClick={() => setSelectedMember(member)}
          />
          {buttons(member)}
        </fieldset>
      ),
      className: 'max-md:w-16 max-md:self-center md:text-right',
      header: 'Actions',
      hideHeader: true,
      hideStackedLabel: true,
    },
  ];

  return (
    <Card title="Manage access">
      {selectedMember && (
        <MemberModal
          key={selectedMember.id}
          member={selectedMember}
          onClose={() => setSelectedMember(null)}
        />
      )}
      <ErrorText error={error ?? change.error} />
      {isLoading && <Loading />}
      {data && (
        <Tabs
          label="Members by status"
          className="-mx-4 px-1 sm:mx-0 sm:px-0"
          items={statusTabs.map((tab) => {
            const members = data.filter((m) => m.status === tab.status);
            return {
              content: (
                <DataTable
                  columns={columns}
                  rows={members}
                  rowKey={(m) => m.id}
                  empty={tab.empty}
                  mobileRowClassName="max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:py-2"
                />
              ),
              count: members.length,
              id: tab.status,
              label: tab.label,
            };
          })}
        />
      )}
    </Card>
  );
}
