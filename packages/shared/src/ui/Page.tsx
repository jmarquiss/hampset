import type { ReactNode } from 'react';

import { Container } from './Container';
import { Prose } from './Prose';

/** An app page heading with an optional introduction and right-aligned action. */
export function PageHeader({
  action,
  intro,
  title,
}: {
  action?: ReactNode;
  intro?: ReactNode;
  title: ReactNode;
}) {
  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="min-w-0 font-display text-3xl wrap-anywhere text-brand">{title}</h1>
        {action ? <div className="ml-auto">{action}</div> : null}
      </div>
      {intro ? <p className="mt-3 text-muted">{intro}</p> : null}
    </header>
  );
}

/** A page with a title banner, followed by the page content in a `Container`. */
export function Page({
  children,
  intro,
  title,
}: {
  children: ReactNode;
  intro?: ReactNode;
  title: ReactNode;
}) {
  return (
    <>
      <section className="border-b border-line bg-accent-light">
        <Container className="py-10 sm:py-12">
          <h1 className="font-display text-3xl text-brand sm:text-4xl">{title}</h1>
          {intro ? <p className="mt-3 max-w-2xl text-lg text-muted">{intro}</p> : null}
        </Container>
      </section>
      <Container className="space-y-10 py-10 sm:py-12">{children}</Container>
    </>
  );
}

/** A titled block of content within a page. */
export function Section({
  children,
  className,
  title,
}: {
  children: ReactNode;
  className?: string;
  title: ReactNode;
}) {
  return (
    <section className={className}>
      <h2 className="mb-3 font-display text-2xl text-brand sm:text-3xl">{title}</h2>
      <Prose>{children}</Prose>
    </section>
  );
}
