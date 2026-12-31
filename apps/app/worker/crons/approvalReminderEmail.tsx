import { Button, Heading, Text } from '@react-email/components';

import { createEmail } from '../email';

/** Content for the administrator email sent when member approvals are waiting. */
export function approvalReminderEmail(pendingCount: number, approvalsUrl: string) {
  const count = Number.isFinite(pendingCount) ? Math.max(0, Math.floor(pendingCount)) : 0;
  const url = new URL(approvalsUrl);
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new TypeError('approvalsUrl must use HTTP or HTTPS');
  }
  const message = `${count} ${count === 1 ? 'member is' : 'members are'} waiting for approval.`;
  const subject = message;
  const content = (
    <>
      <Heading as="h1">Approval reminder</Heading>
      <Text>{message} Please review the requests in the admin approvals area.</Text>
      <Button
        href={url.toString()}
        style={{ backgroundColor: '#0b1f3a', borderRadius: 5, color: '#fff', padding: '13px 20px' }}
      >
        Review approvals
      </Button>
      <Text style={{ color: '#5b6472', fontSize: 13, marginTop: 20 }}>
        Sign in with an administrator account to review each request.
      </Text>
    </>
  );
  return createEmail({ content, preview: `${message} Review them in the admin area.`, subject });
}
