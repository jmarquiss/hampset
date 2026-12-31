import type { ReactNode } from 'react';

import { club } from '@club/shared/club';
import clubLogo from '@club/shared/logo/scorpion-navy.svg?url';
import themeCss from '@club/shared/theme.css?raw';
import {
  Body,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Row,
  Section,
} from '@react-email/components';
import { render, toPlainText } from '@react-email/render';

import type { Env } from './env';

const FROM_EMAIL = 'noreply@hampset.co.uk';

const defaults = {
  brand: '#0b1f3a',
  ink: '#1a1f29',
  line: '#d9dde3',
  muted: '#5b6472',
  surface: '#f7f8fa',
  white: '#ffffff',
};

const themeColor = (name: keyof typeof defaults) =>
  new RegExp(`--color-${name}:\\s*([^;]+);`).exec(themeCss)?.[1]?.trim() ?? defaults[name];

export const emailColors = {
  brand: themeColor('brand'),
  ink: themeColor('ink'),
  line: themeColor('line'),
  muted: themeColor('muted'),
  surface: themeColor('surface'),
  white: themeColor('white'),
};

export const emailLogoUrl = (appUrl: string) => new URL(clubLogo, appUrl).toString();

export interface EmailContent {
  html: string;
  subject: string;
  text: string;
}

export function EmailLayout({
  children,
  logoUrl,
  preview,
}: {
  children: ReactNode;
  logoUrl: string;
  preview: string;
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: emailColors.surface,
          color: emailColors.ink,
          fontFamily: 'Arial, sans-serif',
          margin: 0,
        }}
      >
        <Container
          style={{
            backgroundColor: emailColors.white,
            border: `1px solid ${emailColors.line}`,
            borderRadius: 8,
            margin: '28px auto',
            maxWidth: 560,
            padding: 28,
          }}
        >
          <Section style={{ borderTop: `5px solid ${emailColors.brand}`, paddingTop: 16 }}>
            <Row>
              <Column style={{ verticalAlign: 'middle', width: 72 }}>
                <Img alt={club.name} height="48" src={logoUrl} width="63" />
              </Column>
              <Column style={{ verticalAlign: 'middle' }}>
                <Heading
                  as="h1"
                  style={{ color: emailColors.brand, fontSize: 24, lineHeight: 1.3, margin: 0 }}
                >
                  {club.name}
                </Heading>
              </Column>
            </Row>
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
  logoUrl,
  preview,
  subject,
}: {
  content: ReactNode;
  logoUrl: string;
  preview: string;
  subject: string;
}): Promise<EmailContent> {
  const html = await render(
    <EmailLayout logoUrl={logoUrl} preview={preview}>
      {content}
    </EmailLayout>,
  );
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
