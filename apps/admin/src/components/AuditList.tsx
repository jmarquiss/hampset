import { Card, DataTable, ErrorText, Loading, Modal, type Column } from '@club/shared/ui';
import { useState } from 'react';

import { formatDate, useAudit, type AuditEntry } from '../lib/queries';

const actionLabels = {
  approve: 'Approved',
  delete: 'Deleted',
  disable: 'Disabled',
  enable: 'Re-enabled',
  'update-roles': 'Updated roles',
} satisfies Record<AuditEntry['action'], string>;

const displayValue = (value: string | string[]) =>
  Array.isArray(value) ? value.join(', ') || 'No roles' : value;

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
            { cell: (change) => (change.field === 'roles' ? 'Roles' : 'Status'), header: 'Field' },
            { cell: (change) => displayValue(change.before), header: 'Before' },
            { cell: (change) => displayValue(change.after), header: 'After' },
          ]}
          rows={entry.changes}
          rowKey={(change) => change.field}
          empty="No changes recorded."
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
    { cell: (e) => formatDate(e.createdAt), className: 'md:whitespace-nowrap', header: 'When' },
    { cell: (e) => e.actorEmail, className: 'wrap-anywhere', header: 'Admin' },
    { cell: (e) => actionLabels[e.action], header: 'Action' },
    {
      cell: (e) => e.targetEmail,
      className: 'font-semibold wrap-anywhere',
      header: 'Member',
    },
    {
      cell: (entry) => (
        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-full text-brand transition hover:bg-accent-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-light"
          aria-label={`View ${actionLabels[entry.action].toLowerCase()} details for ${entry.targetEmail}`}
          title="View activity details"
          onClick={() => setSelectedEntry(entry)}
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      ),
      className: 'md:text-right',
      header: 'Details',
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
        <DataTable columns={columns} rows={entries} rowKey={(e) => e.id} empty="No activity yet." />
      )}
    </Card>
  );
}
