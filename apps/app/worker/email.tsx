import type { ReactNode } from 'react';

import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Section,
} from '@react-email/components';
import { render, toPlainText } from '@react-email/render';

import type { Env } from './env';

const FROM_EMAIL = 'noreply@hampset.co.uk';
const LOGO_URL = 'https://app.hampset.co.uk/scorpion-navy.svg';

export interface EmailContent {
  html: string;
  subject: string;
  text: string;
}

export function EmailLayout({ children, preview }: { children: ReactNode; preview: string }) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: '#f7f8fa',
          color: '#1a1f29',
          fontFamily: 'Arial, sans-serif',
          margin: 0,
        }}
      >
        <Container
          style={{
            backgroundColor: '#fff',
            border: '1px solid #d9dde3',
            borderRadius: 8,
            margin: '28px auto',
            maxWidth: 560,
            padding: 28,
          }}
        >
          <Section style={{ borderTop: '5px solid #0b1f3a', paddingTop: 16 }}>
            <Img alt="Hampset Cricket Club" height="48" src={LOGO_URL} width="63" />
            <Heading as="h1" style={{ color: '#1a1f29', fontSize: 24, lineHeight: 1.3 }}>
              Hampset Cricket Club
            </Heading>
            {children}
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

/** Build email-safe HTML and its plain text alternative from one React Email template. */
export async function createEmail({
  content,
  preview,
  subject,
}: {
  content: ReactNode;
  preview: string;
  subject: string;
}): Promise<EmailContent> {
  const html = await render(<EmailLayout preview={preview}>{content}</EmailLayout>);
  return { html, subject, text: toPlainText(html) };
}

/** Send a private Resend message to each recipient, in batches of at most 100. */
export async function sendEmail(
  env: Env,
  email: EmailContent,
  recipients: string[],
  idempotencyKey: string,
): Promise<void> {
  if (!env.RESEND_API_KEY) throw new Error('Email sending requires RESEND_API_KEY');

  for (let offset = 0; offset < recipients.length; offset += 100) {
    const batch = recipients.slice(offset, offset + 100).map((to) => ({
      from: FROM_EMAIL,
      ...email,
      to: [to],
    }));
    const response = await fetch('https://api.resend.com/emails/batch', {
      body: JSON.stringify(batch),
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `${idempotencyKey}-${offset / 100}`,
      },
      method: 'POST',
    });
    if (!response.ok) {
      console.error(`Email batch ${offset / 100 + 1} failed (${response.status})`);
      throw new Error(`Resend rejected an email batch (${response.status})`);
    }
  }
}
