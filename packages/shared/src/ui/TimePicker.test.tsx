import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TimePicker } from './TimePicker';

afterEach(cleanup);

describe('TimePicker', () => {
  it('offers quarter-hour choices and reports the selected time', () => {
    const onChange = vi.fn();
    render(<TimePicker label="Start time" value="09:00" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Start time/ }));
    expect(screen.queryByRole('option', { name: '09:10' })).toBeNull();
    const option = screen.getByRole('option', { name: '09:15' });
    fireEvent.click(option);
    expect(onChange).toHaveBeenCalledWith('09:15');
  });

  it('associates validation feedback and prevents changes while disabled', () => {
    render(
      <>
        <p id="time-error">End time must be after start time.</p>
        <TimePicker
          label="End time"
          value="09:00"
          onChange={vi.fn()}
          invalid
          disabled
          describedBy="time-error"
        />
      </>,
    );
    const button = screen.getByRole('button', { name: /End time/ });
    expect(button.hasAttribute('disabled')).toBe(true);
    expect(button.getAttribute('aria-describedby')).toContain('time-error');
  });
});
