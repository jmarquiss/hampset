import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

import { cx } from './cx';

const tones = {
  brand: 'text-brand hover:bg-accent-light',
  danger: 'text-danger hover:bg-danger/10',
  light: 'text-white hover:bg-brand-light',
  muted: 'text-muted hover:bg-accent-light hover:text-brand',
};

/** A borderless icon action with a required accessible label and a native tooltip. */
export function IconButton({
  className,
  icon: Icon,
  label,
  size = 'sm',
  title = label,
  tone = 'brand',
  type = 'button',
  ...props
}: {
  icon: LucideIcon;
  label: string;
  size?: 'md' | 'sm';
  tone?: keyof typeof tones;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'>) {
  return (
    <button
      {...props}
      type={type}
      aria-label={label}
      title={title}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'size-8' : 'size-10',
        tones[tone],
        className,
      )}
    >
      <Icon aria-hidden="true" size={size === 'sm' ? 18 : 20} />
    </button>
  );
}
