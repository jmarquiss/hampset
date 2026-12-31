import { api } from '@club/shared/api';
import { Button, Card, ErrorText, Loading } from '@club/shared/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { Booking } from '../../worker/schemas/booking.schema';

import { bookingStatusLabel, myBookings } from '../lib/bookings';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full' });
const timeFormat = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short' });

function formatSession(start: Date, end: Date) {
  const startDate = dateFormat.format(start);
  const endDate = dateFormat.format(end);
  return startDate === endDate
    ? `${startDate}, ${timeFormat.format(start)} to ${timeFormat.format(end)}`
    : `${startDate}, ${timeFormat.format(start)} to ${endDate}, ${timeFormat.format(end)}`;
}

const coachBookings = {
  queryFn: () => api<Booking[]>('/me/coach-bookings'),
  queryKey: ['coach-bookings'],
};
const decisions = [
  { busyLabel: 'Confirming…', label: 'Confirm', status: 'confirmed', variant: 'primary' },
  { busyLabel: 'Declining…', label: 'Decline', status: 'rejected', variant: 'secondary' },
] as const;

export function BookingRequests({ incoming = false }: { incoming?: boolean }) {
  const client = useQueryClient();
  const { data = [], error, isPending } = useQuery(incoming ? coachBookings : myBookings);
  const [now, setNow] = useState(Date.now);
  const hasPending = data.some((booking) => booking.status === 'pending');
  useEffect(() => {
    if (!hasPending) return;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [hasPending]);
  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'confirmed' | 'rejected' }) =>
      api(`/me/coach-bookings/${encodeURIComponent(id)}`, { body: { status }, method: 'PATCH' }),
    onSettled: async (_booking, error, { status }) => {
      const refreshAvailability = error !== null || status === 'rejected';
      await Promise.all([
        client.invalidateQueries({ queryKey: coachBookings.queryKey }),
        refreshAvailability && client.invalidateQueries({ queryKey: ['coach-availability'] }),
        refreshAvailability && client.invalidateQueries({ queryKey: ['coach'] }),
      ]);
    },
  });

  if (isPending) return <Loading />;
  if (error) return <ErrorText error={error} />;
  const sortedBookings = [...data].sort(
    (left, right) =>
      Math.abs(new Date(left.startsAt).getTime() - now) -
      Math.abs(new Date(right.startsAt).getTime() - now),
  );
  if (data.length === 0 && !update.error && !update.isSuccess) {
    return (
      <p className="text-muted">
        {incoming
          ? 'You have no session requests.'
          : 'You have not requested a coaching session yet.'}
      </p>
    );
  }
  return (
    <section>
      <ul className="space-y-4">
        {sortedBookings.map((booking) => {
          const pending = booking.status === 'pending';
          const expired = new Date(booking.startsAt).getTime() <= now;
          const activeDecision = update.isPending && update.variables.id === booking.id;
          return (
            <li key={booking.id}>
              <Card
                level={3}
                title={formatSession(new Date(booking.startsAt), new Date(booking.endsAt))}
                subtitle={
                  incoming ? `Requested by ${booking.memberName}` : `Coach: ${booking.coachName}`
                }
                action={
                  incoming && pending && !expired ? (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {decisions.map(({ busyLabel, label, status, variant }) => (
                        <Button
                          key={status}
                          size="sm"
                          variant={variant}
                          disabled={update.isPending}
                          onClick={() => update.mutate({ id: booking.id, status })}
                        >
                          {activeDecision && update.variables.status === status ? busyLabel : label}
                        </Button>
                      ))}
                    </div>
                  ) : undefined
                }
              >
                <p className="text-sm font-medium" role="status">
                  {pending && expired
                    ? 'Expired: session start time has passed'
                    : bookingStatusLabel[booking.status]}
                </p>
              </Card>
            </li>
          );
        })}
      </ul>
      {update.error && (
        <div className="mt-3">
          <ErrorText error={update.error} />
        </div>
      )}
      {update.isSuccess && (
        <p role="status" className="mt-3 text-sm">
          Request updated.
        </p>
      )}
    </section>
  );
}
