import { useId, type ComponentProps, type ReactNode } from 'react';

import { cx } from './cx';

const inputClass =
  'mt-1 block w-full rounded border border-line bg-white p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-light disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger';

/** A labelled, themed input accepting native input props and an optional explicit id. */
export function Input({
  className,
  id,
  label,
  ...props
}: { label: ReactNode } & ComponentProps<'input'>) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <div>
      <label className="block" htmlFor={inputId}>
        {label}
      </label>
      <input {...props} id={inputId} className={cx(inputClass, className)} />
    </div>
  );
}

/** A multiline input with the same styling and native props as the shared input. */
export function Textarea({
  className,
  id,
  label,
  ...props
}: { label: ReactNode } & ComponentProps<'textarea'>) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <div>
      <label className="block" htmlFor={inputId}>
        {label}
      </label>
      <textarea {...props} id={inputId} className={cx(inputClass, className)} />
    </div>
  );
}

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
