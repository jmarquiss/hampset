import { api } from '@club/shared/api';
import { Button, Card, ErrorText, Loading } from '@club/shared/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { Booking } from '../../worker/schemas/booking.schema';

import { bookingStatusLabel, myBookings } from '../lib/bookings';

const dateTime = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'full',
  timeStyle: 'short',
});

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
  const title = incoming ? 'Session requests' : 'Your session requests';
  if (data.length === 0 && !update.error && !update.isSuccess) {
    return (
      <Card title={title}>
        <p>
          {incoming
            ? 'You have no session requests.'
            : 'You have not requested a coaching session yet.'}
        </p>
      </Card>
    );
  }
  return (
    <Card title={title}>
      <p className="mb-3 text-sm text-muted">Times are shown in your local time zone.</p>
      <ul className="space-y-3">
        {data.map((booking) => {
          const pending = booking.status === 'pending';
          const expired = new Date(booking.startsAt).getTime() <= now;
          const activeDecision = update.isPending && update.variables.id === booking.id;
          return (
            <li key={booking.id} className="rounded-sm border border-line p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {dateTime.formatRange(new Date(booking.startsAt), new Date(booking.endsAt))}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {incoming
                      ? `Requested by ${booking.memberName}`
                      : `Coach: ${booking.coachName}`}
                  </p>
                  <p className="mt-2 text-sm font-medium" role="status">
                    {pending && expired
                      ? 'Expired: session start time has passed'
                      : bookingStatusLabel[booking.status]}
                  </p>
                </div>
                {incoming && pending && !expired && (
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
                )}
              </div>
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
    </Card>
  );
}
