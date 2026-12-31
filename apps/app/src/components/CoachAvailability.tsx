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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import type { Booking } from '../../worker/schemas/booking.schema';
import type { Availability } from '../../worker/schemas/coach.schema';

import { bookingStatusLabel, myBookings } from '../lib/bookings';

const dayDescriptions = {
  available: 'Sessions available',
  full: 'All sessions booked',
  none: 'No sessions',
};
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
  viewerId,
}: {
  editable?: boolean;
  slots: Availability[];
  viewerId?: string;
}) {
  const client = useQueryClient();
  const { data: bookings = [] } = useQuery({
    ...myBookings,
    enabled: !editable && slots.length > 0 && slots[0]?.coachId !== viewerId,
  });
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
  const timeError = dateInput && !validDate ? 'Choose today or a future date.' : session.error;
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
  const request = useMutation({
    mutationFn: (slot: Availability) =>
      api<Booking>(
        `/coaches/${encodeURIComponent(slot.coachId)}/availability/${encodeURIComponent(slot.id)}/booking`,
        { method: 'POST' },
      ),
    onSettled: async (booking, _error, slot) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['coach', slot.coachId] }),
        booking && client.invalidateQueries({ queryKey: myBookings.queryKey }),
      ]);
    },
  });
  const slotsByDay = new Map<string, Availability[]>();
  for (const slot of slots) {
    const day = calendarDateKey(new Date(slot.startsAt));
    const daySlots = slotsByDay.get(day);
    if (daySlots) daySlots.push(slot);
    else slotsByDay.set(day, [slot]);
  }
  const selectedSlots = slotsByDay.get(selected) ?? [];
  const dayStatus = (date: Date) => {
    const slotsOnDay = slotsByDay.get(calendarDateKey(date));
    if (!slotsOnDay) return 'none';
    return slotsOnDay.every((slot) => slot.isBooked) ? 'full' : 'available';
  };
  return (
    <Card title="Coaching availability">
      {!editable && (
        <p className="mb-4 text-sm text-muted">
          Times are shown in your local time zone. Requests need coach approval.
        </p>
      )}
      {slots.length === 0 && (
        <p className="mb-4">No upcoming coaching availability has been added yet.</p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <Calendar
            minDate={today}
            month={month}
            onMonthChange={setMonth}
            selectedDate={selected}
            onSelectDate={(date) => {
              setSelected(date);
              setDateInput(date);
              save.reset();
            }}
            getDayDescription={(date) => dayDescriptions[dayStatus(date)]}
            getDayStatus={dayStatus}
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
                className="size-3 rounded-sm border border-warning/40 bg-warning-light"
              />
              Booked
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
            {selectedSlots.map((slot) => {
              const slotBookings = bookings.filter((booking) => booking.availabilityId === slot.id);
              const activeBooking = slotBookings.find((booking) => booking.status !== 'rejected');
              const booked = slot.isBooked && !activeBooking;
              const ownStatus = booked ? undefined : (activeBooking ?? slotBookings[0])?.status;
              const ownSlot = slot.coachId === viewerId;
              const startsAt = new Date(slot.startsAt);
              const endsAt = new Date(slot.endsAt);
              const startTime = timeFormat.format(startsAt);
              return (
                <li
                  key={slot.id}
                  className="flex flex-col items-start gap-3 rounded-sm border border-line p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-2">
                    <span className="block">
                      {startTime} – {timeFormat.format(endsAt)}
                      {calendarDateKey(endsAt) !== calendarDateKey(startsAt) && (
                        <span className="text-xs text-muted">
                          {' '}
                          (
                          {endsAt.toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                          })}
                          )
                        </span>
                      )}
                    </span>
                    {!editable && ownStatus && (
                      <p className="text-sm font-medium" role="status">
                        Your request: {bookingStatusLabel[ownStatus]}
                      </p>
                    )}
                    {!editable && booked && (
                      <p className="text-sm font-medium text-muted">Booked</p>
                    )}
                  </div>
                  {editable && !slot.isBooked && (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={remove.isPending}
                      aria-label={`Remove session at ${startTime}`}
                      onClick={() => {
                        remove.mutate(slot.id);
                      }}
                    >
                      Remove
                    </Button>
                  )}
                  {editable && slot.isBooked && (
                    <span className="text-sm font-medium text-muted">Booked</span>
                  )}
                  {!editable && !activeBooking && !booked && !ownSlot && (
                    <Button
                      size="sm"
                      aria-label={`Request session at ${startTime} on ${startsAt.toLocaleDateString('en-GB', { dateStyle: 'long' })}`}
                      disabled={request.isPending}
                      onClick={() => request.mutate(slot)}
                    >
                      {request.isPending && request.variables.id === slot.id
                        ? 'Requesting…'
                        : 'Request session'}
                    </Button>
                  )}
                  {!editable && ownSlot && (
                    <span className="text-sm text-muted">Your availability</span>
                  )}
                </li>
              );
            })}
          </ul>
          {request.error && <ErrorText error={request.error} />}
          {request.isSuccess && (
            <p role="status" className="text-sm">
              Request sent. The coach will confirm or decline it.
            </p>
          )}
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
