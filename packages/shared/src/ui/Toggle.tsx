import type { ComponentProps } from 'react';

import { cx } from './cx';

/** A labelled themed switch with native keyboard and form behaviour. */
export function Toggle({
  children,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'role' | 'type'>) {
  return (
    <label className="inline-flex flex-col items-start gap-1">
      <input {...props} type="checkbox" role="switch" className={cx('peer sr-only', className)} />
      <span className="peer-disabled:opacity-50">{children}</span>
      <span
        aria-hidden="true"
        className="relative h-6 w-11 shrink-0 rounded-full bg-muted transition-colors peer-checked:bg-brand peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-light peer-disabled:cursor-not-allowed peer-disabled:opacity-50 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5 motion-reduce:transition-none motion-reduce:after:transition-none"
      />
    </label>
  );
}
