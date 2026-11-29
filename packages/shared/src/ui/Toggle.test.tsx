import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Toggle } from './Toggle';

afterEach(cleanup);

describe('Toggle', () => {
  it('toggles through its label and includes checked values in form submissions', () => {
    const onChange = vi.fn();
    const view = render(
      <form>
        <Toggle name="coach" value="yes" onChange={onChange}>
          Coach
        </Toggle>
      </form>,
    );
    const toggle = screen.getByRole<HTMLInputElement>('switch', { name: 'Coach' });
    const form = view.container.querySelector('form');
    if (!form) throw new Error('Expected a form');

    expect(toggle.checked).toBe(false);
    expect(new FormData(form).has('coach')).toBe(false);
    fireEvent.click(screen.getByText('Coach'));
    expect(toggle.checked).toBe(true);
    expect(onChange).toHaveBeenCalledOnce();
    expect(new FormData(form).get('coach')).toBe('yes');
    fireEvent.click(screen.getByText('Coach'));
    expect(toggle.checked).toBe(false);
  });

  it('inherits the disabled state from a busy form fieldset', () => {
    const onChange = vi.fn();
    render(
      <fieldset disabled>
        <Toggle defaultChecked onChange={onChange}>
          Coach
        </Toggle>
      </fieldset>,
    );

    fireEvent.click(screen.getByText('Coach'));
    const toggle = screen.getByRole<HTMLInputElement>('switch', { name: 'Coach' });
    expect(toggle.matches(':disabled')).toBe(true);
    expect(toggle.checked).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });
});
