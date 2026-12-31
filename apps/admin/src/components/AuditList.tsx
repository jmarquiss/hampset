import {
  Card,
  DataTable,
  ErrorText,
  IconButton,
  Loading,
  Modal,
  type Column,
} from '@club/shared/ui';
import { Eye } from 'lucide-react';
import { useState } from 'react';

import { formatDate, useAudit, type AuditEntry } from '../lib/queries';

const actionLabels = {
  approve: 'Approved',
  delete: 'Deleted',
  disable: 'Disabled',
  enable: 'Re-enabled',
  'update-roles': 'Updated roles',
  'update-settings': 'Updated member settings',
} satisfies Record<AuditEntry['action'], string>;

const fieldLabels = {
  adminEmails: 'Receive admin emails',
  roles: 'Roles',
  status: 'Status',
} as const;

export function formatAuditValue(value: boolean | string | string[]): string {
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  return Array.isArray(value) ? value.join(', ') || 'No roles' : value;
}

function AuditDetails({ entry, onClose }: { entry: AuditEntry; onClose: () => void }) {
  const details = [
    ['Entry ID', String(entry.id)],
    ['When', new Date(entry.createdAt).toLocaleString('en-GB')],
    ['Admin', entry.actorEmail],
    ['Action', actionLabels[entry.action]],
    ['Member', entry.targetEmail],
    ['User ID', entry.targetUserId],
  ];
  return (
    <Modal title="Activity details" onClose={onClose}>
      <dl className="grid gap-3">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-6 mb-3 font-semibold">Changes</h3>
      {entry.changes?.length ? (
        <DataTable
          columns={[
            { cell: (change) => fieldLabels[change.field], header: 'Field' },
            { cell: (change) => formatAuditValue(change.before), header: 'Before' },
            { cell: (change) => formatAuditValue(change.after), header: 'After' },
          ]}
          rows={entry.changes}
          rowKey={(change) => change.field}
          empty="No changes recorded."
          stackOnMobile={false}
        />
      ) : (
        <p className="text-sm text-muted">Change details were not recorded for this entry.</p>
      )}
    </Modal>
  );
}

/** The latest admin actions on members, newest first. */
export function AuditList() {
  const { data: entries, error, isLoading } = useAudit();
  const [selectedEntry, setSelectedEntry] = useState<AuditEntry | null>(null);
  const columns: Column<AuditEntry>[] = [
    {
      cell: (e) => formatDate(e.createdAt),
      className:
        'max-md:col-start-1 max-md:row-start-1 max-md:self-center max-md:text-xs max-md:text-muted md:whitespace-nowrap',
      header: 'When',
      hideStackedLabel: true,
    },
    { cell: (e) => e.actorEmail, className: 'wrap-anywhere', header: 'Admin', hideOnMobile: true },
    {
      cell: (e) => actionLabels[e.action],
      className: 'max-md:col-start-2 max-md:row-start-1 max-md:self-center max-md:text-right',
      header: 'Action',
      hideStackedLabel: true,
    },
    {
      cell: (e) => e.targetEmail,
      className:
        'font-semibold wrap-anywhere max-md:col-start-1 max-md:row-start-2 max-md:self-center',
      header: 'Member',
      hideStackedLabel: true,
    },
    {
      cell: (entry) => (
        <IconButton
          icon={Eye}
          label={`View ${actionLabels[entry.action].toLowerCase()} details for ${entry.targetEmail}`}
          title="View activity details"
          size="md"
          onClick={() => setSelectedEntry(entry)}
        />
      ),
      className: 'max-md:col-start-2 max-md:row-start-2 max-md:text-right md:text-right',
      header: 'Details',
      hideHeader: true,
      hideStackedLabel: true,
    },
  ];

  return (
    <Card title="Recent activity">
      {selectedEntry && (
        <AuditDetails entry={selectedEntry} onClose={() => setSelectedEntry(null)} />
      )}
      <ErrorText error={error} />
      {isLoading && <Loading />}
      {entries && (
        <DataTable
          columns={columns}
          rows={entries}
          rowKey={(e) => e.id}
          empty="No activity yet."
          mobileRowClassName="max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:py-2"
        />
      )}
    </Card>
  );
}
