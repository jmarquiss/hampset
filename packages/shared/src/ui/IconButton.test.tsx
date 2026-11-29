import { fireEvent, render, screen } from '@testing-library/react';
import { Pencil } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';

import { IconButton } from './IconButton';

describe('IconButton', () => {
  it('labels the action and does not submit its enclosing form', () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn((event: React.SubmitEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <IconButton icon={Pencil} label="Edit member" onClick={onClick} />
      </form>,
    );
    const button = screen.getByRole('button', { name: 'Edit member' });
    expect(button.getAttribute('title')).toBe('Edit member');
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('prevents disabled actions', () => {
    const onClick = vi.fn();
    render(<IconButton icon={Pencil} label="Edit disabled member" disabled onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit disabled member' }));
    expect(onClick).not.toHaveBeenCalled();
  });
});
