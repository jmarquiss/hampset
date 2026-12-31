import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Calendar, calendarDateKey } from './Calendar';

afterEach(cleanup);

describe('Calendar', () => {
  it('supports leap days, custom day content and controlled selection', () => {
    const onSelectDate = vi.fn();
    const props = {
      getDayDescription: (date: Date) => `${calendarDateKey(date)} event`,
      month: new Date(2028, 1, 15),
      onMonthChange: vi.fn(),
      onSelectDate,
      renderDay: (date: Date) => (date.getDate() === 29 ? <span>Club event</span> : null),
      selectedDate: '2028-02-28',
    };
    const { rerender } = render(<Calendar {...props} />);
    const day = screen.getByRole('button', { name: /Tuesday, 29 February 2028/ });
    expect(day.textContent).toContain('Club event');
    expect(day.getAttribute('aria-describedby')).toContain(screen.getByText('2028-02-29 event').id);
    expect(day.closest('td')?.getAttribute('aria-selected')).not.toBe('true');
    fireEvent.click(day);
    expect(onSelectDate).toHaveBeenCalledWith('2028-02-29');
    rerender(<Calendar {...props} selectedDate="2028-02-29" />);
    expect(day.closest('td')?.getAttribute('aria-selected')).toBe('true');
  });

  it('navigates across years and updates when the parent changes the month', () => {
    const onMonthChange = vi.fn();
    const props = {
      month: new Date(2026, 11, 31),
      onMonthChange,
      onSelectDate: vi.fn(),
      selectedDate: '2026-12-02',
    };
    const { rerender } = render(<Calendar {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(onMonthChange).toHaveBeenLastCalledWith(new Date(2027, 0, 31));
    rerender(<Calendar {...props} month={new Date(2027, 0, 1)} />);
    expect(screen.getByRole('grid', { name: 'Calendar, January 2027' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(onMonthChange).toHaveBeenLastCalledWith(new Date(2026, 11, 1));
  });

  it('disables dates before the minimum and prevents navigating to earlier months', () => {
    render(
      <Calendar
        minDate="2027-01-15"
        month={new Date(2027, 0, 1)}
        selectedDate="2027-01-15"
        onMonthChange={vi.fn()}
        onSelectDate={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Previous month' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(
      screen
        .getByRole('button', { name: /Thursday, 14 January 2027/ })
        .getAttribute('aria-disabled'),
    ).toBe('true');
    expect(
      screen.getByRole('button', { name: /Friday, 15 January 2027/ }).getAttribute('aria-disabled'),
    ).toBeNull();
  });

  it('formats local date keys with padded months and days', () => {
    expect(calendarDateKey(new Date(2026, 0, 2, 23, 30))).toBe('2026-01-02');
  });

  it('supports available, fully booked and empty days while preserving selection', () => {
    render(
      <Calendar
        month={new Date(2027, 0, 1)}
        selectedDate="2027-01-02"
        onMonthChange={vi.fn()}
        onSelectDate={vi.fn()}
        getDayStatus={(date) =>
          date.getDate() === 1 ? 'available' : date.getDate() === 2 ? 'full' : 'none'
        }
        getDayDescription={(date) => (date.getDate() === 2 ? 'Fully booked' : '')}
      />,
    );
    const full = screen.getByRole('button', { name: /Saturday, 2 January 2027/ });
    expect(full.getAttribute('data-status')).toBe('full');
    expect(full.closest('td')?.getAttribute('aria-selected')).toBe('true');
    expect(full.getAttribute('aria-describedby')).toContain(screen.getByText('Fully booked').id);
    expect(
      screen.getByRole('button', { name: /Friday, 1 January 2027/ }).getAttribute('data-status'),
    ).toBe('available');
    expect(
      screen.getByRole('button', { name: /Sunday, 3 January 2027/ }).getAttribute('data-status'),
    ).toBe('none');
  });
});
