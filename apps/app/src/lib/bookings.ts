import { api } from '@club/shared/api';
import { queryOptions } from '@tanstack/react-query';

import type { Booking } from '../../worker/schemas/booking.schema';

export const bookingStatusLabel = {
  confirmed: 'Confirmed',
  pending: 'Awaiting coach approval',
  rejected: 'Declined',
} satisfies Record<Booking['status'], string>;

export const myBookings = queryOptions({
  queryFn: () => api<Booking[]>('/me/bookings'),
  queryKey: ['my-bookings'],
});
