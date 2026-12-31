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

const sessionTime = (value: string) =>
  new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/London',
  }).format(new Date(value));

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
  actionUrl: string,
  logoUrl: string,
): Promise<EmailContent> {
  const time = sessionTime(startsAt);
  return createEmail({
    content: (
      <>
        <Heading as="h1">New session request</Heading>
        <Text>
          {memberName} requested a coaching session for {time}.
        </Text>
        {actionButton('Review request', actionUrl)}
      </>
    ),
    logoUrl,
    preview: `${memberName} requested a session for ${time}.`,
    subject: `New session request from ${memberName}`,
  });
}

export function bookingDecisionEmail(
  status: 'confirmed' | 'rejected',
  coachName: string,
  startsAt: string,
  actionUrl: string,
  logoUrl: string,
): Promise<EmailContent> {
  const accepted = status === 'confirmed';
  const time = sessionTime(startsAt);
  const message = accepted
    ? `${coachName} accepted your coaching session request for ${time}.`
    : `${coachName} declined your coaching session request for ${time}.`;
  return createEmail({
    content: (
      <>
        <Heading as="h1">Request {accepted ? 'accepted' : 'declined'}</Heading>
        <Text>{message}</Text>
        {actionButton(accepted ? 'View your sessions' : 'Find another session', actionUrl)}
      </>
    ),
    logoUrl,
    preview: message,
    subject: `Your session request was ${accepted ? 'accepted' : 'declined'}`,
  });
}
