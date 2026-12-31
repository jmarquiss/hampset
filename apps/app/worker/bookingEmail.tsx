import { Button, Heading, Text } from '@react-email/components';

import type { EmailContent } from './email';

import { createEmail, emailColors } from './email';

const actionStyle = {
  backgroundColor: emailColors.brand,
  border: `1px solid ${emailColors.brand}`,
  borderRadius: 9999,
  color: emailColors.white,
  display: 'inline-block',
  fontSize: 14,
  fontWeight: 600,
  padding: '8px 20px',
  textAlign: 'center' as const,
  textDecoration: 'none',
};

const sessionDate = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'full',
  timeZone: 'Europe/London',
});
const sessionTime = new Intl.DateTimeFormat('en-GB', {
  timeStyle: 'short',
  timeZone: 'Europe/London',
});

function formatSession(startsAt: string, endsAt: string) {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const startDate = sessionDate.format(start);
  const endDate = sessionDate.format(end);
  return startDate === endDate
    ? `${startDate}, ${sessionTime.format(start)} to ${sessionTime.format(end)}`
    : `${startDate}, ${sessionTime.format(start)} to ${endDate}, ${sessionTime.format(end)}`;
}

function actionButton(label: string, url: string) {
  return (
    <Button href={url} style={actionStyle}>
      {label}
    </Button>
  );
}

export function bookingRequestEmail(
  memberName: string,
  startsAt: string,
  endsAt: string,
  actionUrl: string,
  logoUrl: string,
): Promise<EmailContent> {
  const session = formatSession(startsAt, endsAt);
  return createEmail({
    content: (
      <>
        <Heading as="h1">{session}</Heading>
        <Text>Requested by {memberName}</Text>
        <Text>Awaiting coach approval</Text>
        {actionButton('Review request', actionUrl)}
      </>
    ),
    logoUrl,
    preview: `${session} · Requested by ${memberName}`,
    subject: `New session request from ${memberName}`,
  });
}

export function bookingDecisionEmail(
  status: 'confirmed' | 'rejected',
  coachName: string,
  startsAt: string,
  endsAt: string,
  actionUrl: string,
  logoUrl: string,
): Promise<EmailContent> {
  const accepted = status === 'confirmed';
  const session = formatSession(startsAt, endsAt);
  const statusLabel = accepted ? 'Confirmed' : 'Declined';
  return createEmail({
    content: (
      <>
        <Heading as="h1">{session}</Heading>
        <Text>Coach: {coachName}</Text>
        <Text>{statusLabel}</Text>
        {actionButton(accepted ? 'View your sessions' : 'Find another session', actionUrl)}
      </>
    ),
    logoUrl,
    preview: `${session} · Coach: ${coachName} · ${statusLabel}`,
    subject: `Your session request was ${accepted ? 'accepted' : 'declined'}`,
  });
}
