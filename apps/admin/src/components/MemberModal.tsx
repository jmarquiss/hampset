import { roles } from '@club/db';
import { Button, ErrorText, Form, FormActions, FormSection, Modal, Toggle } from '@club/shared/ui';
import { useId, useState } from 'react';

import { formatDate, useMemberSettings, type Member } from '../lib/queries';

/** Edits a local draft; only Save persists changes to the member. */
export function MemberModal({ member, onClose }: { member: Member; onClose: () => void }) {
  const [selectedRoles, setSelectedRoles] = useState(member.roles);
  const [adminEmails, setAdminEmails] = useState(member.adminEmails);
  const change = useMemberSettings();
  const roleChanged = roles.some(
    (role) => member.roles.includes(role) !== selectedRoles.includes(role),
  );
  const adminEmailsChanged = member.adminEmails !== adminEmails;
  const changed = roleChanged || adminEmailsChanged;
  const descriptionId = useId();
  const details = [
    { label: 'Name', value: member.name },
    { label: 'Status', value: member.status },
    { className: 'col-span-2', label: 'Email', value: member.email },
    { label: 'User ID', value: member.id },
    { label: 'Signed up', value: formatDate(member.createdAt) },
  ];

  return (
    <Modal busy={change.isPending} title="Member details" onClose={onClose}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        {details.map(({ className, label, value }) => (
          <div key={label} className={className}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-sm wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <Form
        busy={change.isPending}
        className="mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (changed && !change.isPending) {
            change.mutate(
              {
                ...(adminEmailsChanged ? { adminEmails } : {}),
                id: member.id,
                ...(roleChanged ? { roles: selectedRoles } : {}),
              },
              { onSuccess: onClose },
            );
          }
        }}
      >
        <FormSection title="Roles">
          {roles.map((role) => (
            <Toggle
              key={role}
              checked={selectedRoles.includes(role)}
              onChange={(event) => {
                setSelectedRoles(
                  event.target.checked
                    ? [...selectedRoles, role]
                    : selectedRoles.filter((current) => !new Set([role]).has(current)),
                );
              }}
            >
              {role.charAt(0).toUpperCase() + role.slice(1)}
            </Toggle>
          ))}
        </FormSection>
        <FormSection title="Notifications">
          <div className="space-y-1">
            <Toggle
              aria-describedby={descriptionId}
              checked={adminEmails}
              onChange={(event) => setAdminEmails(event.target.checked)}
            >
              Receive approval reminders
            </Toggle>
            <p id={descriptionId} className="max-w-prose text-sm text-muted">
              Active members with this on get an email when sign-ups are waiting.
            </p>
          </div>
        </FormSection>
        <ErrorText error={change.error} />
        <FormActions>
          <Button disabled={change.isPending} variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!changed || change.isPending} type="submit">
            {change.isPending ? 'Saving...' : 'Save'}
          </Button>
        </FormActions>
      </Form>
    </Modal>
  );
}
