import type { ComponentProps, ReactNode } from 'react';

import { cx } from './cx';

/** Shared form spacing and a disabled state while a submission is in progress. */
export function Form({
  busy = false,
  children,
  className,
  ...props
}: { busy?: boolean } & ComponentProps<'form'>) {
  return (
    <form {...props} aria-busy={busy} className={className}>
      <fieldset disabled={busy} className="min-w-0 space-y-6">
        {children}
      </fieldset>
    </form>
  );
}

/** An accessible group of related controls. */
export function FormSection({ children, title }: { children: ReactNode; title: string }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 font-semibold">{title}</legend>
      <div className="flex flex-wrap gap-4">{children}</div>
    </fieldset>
  );
}

/** A labelled checkbox using the shared theme and keyboard focus style. */
export function Checkbox({ children, className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <label className="flex items-center gap-2">
      <input
        {...props}
        type="checkbox"
        className={cx(
          'size-4 accent-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-light',
          className,
        )}
      />
      {children}
    </label>
  );
}

export function FormActions({ children }: { children: ReactNode }) {
  return <div className="flex justify-end gap-3">{children}</div>;
}
