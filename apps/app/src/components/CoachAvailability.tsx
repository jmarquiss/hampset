import { api } from '@club/shared/api';
import { parseCoachingSession } from '@club/shared/coaching';
import {
  Button,
  Calendar,
  calendarDateKey,
  Card,
  ErrorText,
  Form,
  Input,
  TimePicker,
} from '@club/shared/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import type { Availability } from '../../worker/schemas/coach.schema';

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone,
});
const lastSessionDate = '9999-12-31';

export function CoachAvailability({
  editable = false,
  slots,
}: {
  editable?: boolean;
  slots: Availability[];
}) {
  const client = useQueryClient();
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [selected, setSelected] = useState(() => calendarDateKey(new Date()));
  // Native date inputs can emit an out-of-range year before all the digits are entered.
  const [dateInput, setDateInput] = useState(selected);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const timeFeedbackId = useId();
  const today = calendarDateKey(new Date());
  const validDate = dateInput === selected && dateInput >= today && dateInput <= lastSessionDate;
  const session = parseCoachingSession(validDate ? selected : '', start, end, timeZone);
  const timeError =
    dateInput && !validDate
      ? 'Choose today or a future date with a four-digit year.'
      : session.error;
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ['coach-availability'] });
    await client.invalidateQueries({ queryKey: ['coach'] });
  };
  const save = useMutation({
    mutationFn: () => {
      if (session.error !== null) throw new Error(session.error);
      return api('/me/coach-availability', {
        body: { endsAt: session.endsAt.toISOString(), startsAt: session.startsAt.toISOString() },
      });
    },
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/me/coach-availability/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
  const selectedSlots = slots.filter(
    (slot) => calendarDateKey(new Date(slot.startsAt)) === selected,
  );
  return (
    <Card title="Coaching availability">
      <p className="mb-4 text-sm text-muted">Booking is not available yet.</p>
      {slots.length === 0 && (
        <p className="mb-4">No upcoming coaching availability has been added yet.</p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <Calendar
            month={month}
            onMonthChange={setMonth}
            selectedDate={selected}
            onSelectDate={(date) => {
              setSelected(date);
              setDateInput(date);
              save.reset();
            }}
            getDayDescription={(date) =>
              slots.some(
                (slot) => calendarDateKey(new Date(slot.startsAt)) === calendarDateKey(date),
              )
                ? 'Sessions available'
                : 'No sessions'
            }
            getDayStatus={(date) =>
              slots.some(
                (slot) => calendarDateKey(new Date(slot.startsAt)) === calendarDateKey(date),
              )
                ? 'available'
                : 'none'
            }
          />
          <ul
            aria-label="Calendar legend"
            className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted"
          >
            <li className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="flex size-3 items-center justify-center rounded-sm border border-success/40 bg-success-light text-success"
              >
                •
              </span>
              Available
            </li>
            <li className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="flex size-3 items-center justify-center rounded-sm border border-warning/40 bg-warning-light text-warning"
              >
                –
              </span>
              Fully booked
            </li>
            <li className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-3 rounded-sm border border-line bg-accent-light"
              />
              No sessions
            </li>
          </ul>
        </div>
        <div className="space-y-4">
          <h3 className="font-semibold">
            {selected
              ? new Date(`${selected}T12:00`).toLocaleDateString('en-GB', { dateStyle: 'full' })
              : 'Choose a date'}
          </h3>
          {selectedSlots.length === 0 && <p>No availability on this day.</p>}
          <ul className="space-y-3">
            {selectedSlots.map((slot) => (
              <li
                key={slot.id}
                className="flex items-center justify-between gap-3 rounded-sm border border-line p-3"
              >
                <span>
                  {timeFormat.format(new Date(slot.startsAt))} –{' '}
                  {timeFormat.format(new Date(slot.endsAt))}
                  {calendarDateKey(new Date(slot.endsAt)) !==
                    calendarDateKey(new Date(slot.startsAt)) && (
                    <span className="text-xs text-muted">
                      {' '}
                      (
                      {new Date(slot.endsAt).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                      })}
                      )
                    </span>
                  )}
                </span>
                {editable && (
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={remove.isPending}
                    aria-label={`Remove session at ${timeFormat.format(new Date(slot.startsAt))}`}
                    onClick={() => {
                      remove.mutate(slot.id);
                    }}
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {remove.error && <ErrorText error={remove.error} />}
          {editable && (
            <Form
              busy={save.isPending}
              onSubmit={(event) => {
                event.preventDefault();
                if (timeError) return;
                save.mutate();
              }}
            >
              <Input
                label="Session date"
                type="date"
                required
                max={lastSessionDate}
                min={today}
                value={dateInput}
                onChange={(event) => {
                  const { validity, value } = event.currentTarget;
                  setDateInput(value);
                  save.reset();
                  if (validity.rangeOverflow || validity.rangeUnderflow || validity.badInput)
                    return;
                  setSelected(value);
                  if (value) {
                    const date = new Date(`${value}T12:00`);
                    date.setDate(1);
                    setMonth(date);
                  }
                }}
              />
              <div className="grid grid-cols-2 gap-3">
                <TimePicker
                  label="Start time"
                  describedBy={timeFeedbackId}
                  disabled={save.isPending}
                  invalid={Boolean(timeError)}
                  value={start}
                  onChange={(value) => {
                    setStart(value);
                    save.reset();
                  }}
                />
                <TimePicker
                  label="End time"
                  describedBy={timeFeedbackId}
                  disabled={save.isPending}
                  invalid={Boolean(timeError)}
                  value={end}
                  onChange={(value) => {
                    setEnd(value);
                    save.reset();
                  }}
                />
              </div>
              <p
                id={timeFeedbackId}
                aria-live="polite"
                className={timeError ? 'text-sm text-danger' : 'text-sm text-muted'}
              >
                {timeError ?? 'Sessions must last 30 minutes to 4 hours, in 15-minute increments.'}
              </p>
              {save.error && <ErrorText error={save.error} />}
              <Button type="submit" disabled={Boolean(timeError)}>
                {save.isPending ? 'Adding…' : 'Add availability'}
              </Button>
              <p role="status">{save.isSuccess ? 'Availability added.' : ''}</p>
            </Form>
          )}
        </div>
      </div>
    </Card>
  );
}
