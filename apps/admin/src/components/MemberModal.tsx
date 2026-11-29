import { roles } from '@club/db';
import {
  Button,
  Checkbox,
  ErrorText,
  Form,
  FormActions,
  FormSection,
  Modal,
} from '@club/shared/ui';
import { useState } from 'react';

import { formatDate, useMemberRoles, type Member } from '../lib/queries';

/** Edits a local draft; only Save persists changes to the member. */
export function MemberModal({ member, onClose }: { member: Member; onClose: () => void }) {
  const [selectedRoles, setSelectedRoles] = useState(member.roles);
  const change = useMemberRoles();
  const changed = roles.some(
    (role) => member.roles.includes(role) !== selectedRoles.includes(role),
  );
  const details = [
    ['Name', member.name],
    ['Email', member.email],
    ['User ID', member.id],
    ['Status', member.status],
    ['Signed up', formatDate(member.createdAt)],
  ];

  return (
    <Modal busy={change.isPending} title="Member details" onClose={onClose}>
      <dl className="grid gap-3">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <Form
        busy={change.isPending}
        className="mt-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (changed && !change.isPending) {
            change.mutate({ id: member.id, roles: selectedRoles }, { onSuccess: onClose });
          }
        }}
      >
        <FormSection title="Roles">
          {roles.map((role) => (
            <Checkbox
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
            </Checkbox>
          ))}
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
