import { Button, Heading, Text } from '@react-email/components';

import { createEmail, emailColors } from '../email';

/** Content for the administrator email sent when member approvals are waiting. */
export function approvalReminderEmail(pendingCount: number, approvalsUrl: string, logoUrl: string) {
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
        style={{
          backgroundColor: emailColors.brand,
          border: `1px solid ${emailColors.brand}`,
          borderRadius: 9999,
          color: emailColors.white,
          display: 'inline-block',
          fontSize: 14,
          fontWeight: 600,
          padding: '8px 20px',
          textAlign: 'center',
          textDecoration: 'none',
        }}
      >
        Review approvals
      </Button>
    </>
  );
  return createEmail({
    content,
    logoUrl,
    preview: `${message} Review them in the admin area.`,
    subject,
  });
}
