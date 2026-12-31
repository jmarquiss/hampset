import { getLocalTimeZone, parseDate } from '@internationalized/date';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import {
  Button as AriaButton,
  Calendar as AriaCalendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  Heading,
  I18nProvider,
} from 'react-aria-components';

import { buttonClass } from './Button';
import { cx } from './cx';

export type CalendarDayStatus = 'available' | 'full' | 'none';

const dayStatusClasses: Record<CalendarDayStatus, string> = {
  available: 'border-success/40 bg-success-light text-success hover:bg-success/15',
  full: 'border-warning/40 bg-warning-light text-warning hover:bg-warning/15',
  none: 'border-line bg-accent-light text-muted hover:bg-accent',
};

const dayStatusMarkers: Record<CalendarDayStatus, string> = {
  available: '•',
  full: '–',
  none: '',
};

/** A local calendar date in YYYY-MM-DD format, without converting to UTC. */
export function calendarDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * A controlled month calendar. Apps own the selected date and visible month, and can add day
 * content and accessible descriptions without coupling the calendar to their data or API.
 */
export function Calendar({
  className,
  getDayDescription,
  getDayStatus,
  minDate,
  month,
  onMonthChange,
  onSelectDate,
  renderDay,
  selectedDate,
}: {
  className?: string;
  getDayDescription?: (date: Date) => string;
  getDayStatus?: (date: Date) => CalendarDayStatus;
  /** Earliest selectable date in YYYY-MM-DD format. */
  minDate?: string;
  month: Date;
  onMonthChange: (month: Date) => void;
  onSelectDate: (date: string) => void;
  renderDay?: (date: Date) => ReactNode;
  selectedDate: string;
}) {
  const descriptionId = useId();
  return (
    <I18nProvider locale="en-GB">
      <AriaCalendar
        aria-label="Calendar"
        className={className}
        firstDayOfWeek="mon"
        minValue={minDate ? parseDate(minDate) : undefined}
        value={selectedDate ? parseDate(selectedDate) : null}
        focusedValue={parseDate(calendarDateKey(month))}
        onChange={(date) => {
          onSelectDate(date.toString());
        }}
        onFocusChange={(date) => {
          onMonthChange(date.toDate(getLocalTimeZone()));
        }}
      >
        <header className="mb-4 flex items-center justify-between gap-2">
          <AriaButton
            slot="previous"
            aria-label="Previous month"
            className={buttonClass('secondary', 'sm', 'min-h-11 min-w-11')}
          >
            <ChevronLeft aria-hidden="true" className="size-4 sm:hidden" />
            <span className="hidden sm:inline">Previous</span>
          </AriaButton>
          <Heading level={3} className="text-center text-sm font-semibold sm:text-base" />
          <AriaButton
            slot="next"
            aria-label="Next month"
            className={buttonClass('secondary', 'sm', 'min-h-11 min-w-11')}
          >
            <ChevronRight aria-hidden="true" className="size-4 sm:hidden" />
            <span className="hidden sm:inline">Next</span>
          </AriaButton>
        </header>
        <CalendarGrid
          weekdayStyle="short"
          className="w-full table-fixed border-separate border-spacing-1"
        >
          <CalendarGridHeader>
            {(day) => (
              <CalendarHeaderCell className="py-2 text-center text-xs font-normal text-muted">
                {day}
              </CalendarHeaderCell>
            )}
          </CalendarGridHeader>
          <CalendarGridBody>
            {(date) => (
              <CalendarCell
                date={date}
                render={(props) => (
                  <div
                    {...props}
                    data-status={getDayStatus?.(date.toDate(getLocalTimeZone()))}
                    aria-describedby={
                      getDayDescription ? `${descriptionId}-${date.toString()}` : undefined
                    }
                  />
                )}
                className={({ isDisabled, isOutsideMonth, isSelected }) =>
                  cx(
                    'relative min-h-11 rounded-sm border px-1 py-2 text-center outline-offset-2 data-focus-visible:outline-2 data-focus-visible:outline-brand sm:px-2',
                    isOutsideMonth && 'invisible',
                    isDisabled && 'cursor-not-allowed opacity-40',
                    getDayStatus
                      ? dayStatusClasses[getDayStatus(date.toDate(getLocalTimeZone()))]
                      : isSelected
                        ? 'border-brand bg-brand text-white'
                        : 'border-line hover:bg-accent-light',
                    getDayStatus &&
                      isSelected &&
                      'font-semibold ring-2 ring-brand ring-offset-2 ring-offset-white',
                  )
                }
              >
                {({ formattedDate }) => (
                  <>
                    <span className="block">{formattedDate}</span>
                    {getDayStatus && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 text-xs leading-none"
                      >
                        {dayStatusMarkers[getDayStatus(date.toDate(getLocalTimeZone()))]}
                      </span>
                    )}
                    {renderDay?.(date.toDate(getLocalTimeZone()))}
                    {getDayDescription && (
                      <span id={`${descriptionId}-${date.toString()}`} className="sr-only">
                        {getDayDescription(date.toDate(getLocalTimeZone()))}
                      </span>
                    )}
                  </>
                )}
              </CalendarCell>
            )}
          </CalendarGridBody>
        </CalendarGrid>
      </AriaCalendar>
    </I18nProvider>
  );
}
