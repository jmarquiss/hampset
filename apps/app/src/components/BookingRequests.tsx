import { api } from '@club/shared/api';
import { Button, Card, ErrorText, Loading } from '@club/shared/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { Booking } from '../../worker/schemas/booking.schema';

const dateTime = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'full',
  timeStyle: 'short',
});

function statusLabel(status: Booking['status']) {
  if (status === 'pending') return 'Awaiting coach approval';
  return status === 'confirmed' ? 'Confirmed' : 'Declined';
}

export function BookingRequests({ incoming = false }: { incoming?: boolean }) {
  const client = useQueryClient();
  const endpoint = incoming ? '/me/coach-bookings' : '/me/bookings';
  const {
    data = [],
    error,
    isPending,
  } = useQuery({
    queryFn: () => api<Booking[]>(endpoint),
    queryKey: [incoming ? 'coach-bookings' : 'my-bookings'],
  });
  const [now, setNow] = useState(0);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'confirmed' | 'rejected' }) =>
      api(`/me/coach-bookings/${encodeURIComponent(id)}`, { body: { status }, method: 'PATCH' }),
    onError: async () => {
      await client.invalidateQueries({ queryKey: ['coach-bookings'] });
      await client.invalidateQueries({ queryKey: ['coach-availability'] });
      await client.invalidateQueries({ queryKey: ['coach'] });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['coach-bookings'] });
      await client.invalidateQueries({ queryKey: ['coach-availability'] });
      await client.invalidateQueries({ queryKey: ['coach'] });
      await client.invalidateQueries({ queryKey: ['my-bookings'] });
    },
  });

  if (isPending) return <Loading />;
  if (error) return <ErrorText error={error} />;
  return (
    <Card title={incoming ? 'Session requests' : 'Your session requests'}>
      <p className="mb-3 text-sm text-muted">Times are shown in your local time zone.</p>
      {data.length === 0 ? (
        <p>
          {incoming
            ? 'You have no session requests.'
            : 'You have not requested a coaching session yet.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {data.map((booking) => (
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
                    {booking.status === 'pending' &&
                    now > 0 &&
                    new Date(booking.startsAt).getTime() <= now
                      ? 'Expired: session start time has passed'
                      : statusLabel(booking.status)}
                  </p>
                </div>
                {incoming &&
                  booking.status === 'pending' &&
                  now > 0 &&
                  new Date(booking.startsAt).getTime() > now && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ id: booking.id, status: 'confirmed' })}
                      >
                        {update.isPending &&
                        update.variables.id === booking.id &&
                        update.variables.status === 'confirmed'
                          ? 'Confirming…'
                          : 'Confirm'}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ id: booking.id, status: 'rejected' })}
                      >
                        {update.isPending &&
                        update.variables.id === booking.id &&
                        update.variables.status === 'rejected'
                          ? 'Declining…'
                          : 'Decline'}
                      </Button>
                    </div>
                  )}
              </div>
            </li>
          ))}
        </ul>
      )}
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
