import { api } from '@club/shared/api';
import { ErrorText, Loading } from '@club/shared/ui';
import { useQuery } from '@tanstack/react-query';

import type { Availability } from '../../worker/schemas/coach.schema';

import { CoachAvailability } from './CoachAvailability';

export function ManageAvailability() {
  const { data, error, isPending } = useQuery({
    queryFn: () => api<Availability[]>('/me/coach-availability'),
    queryKey: ['coach-availability'],
  });
  return (
    <div className="mt-6">
      {isPending ? (
        <Loading />
      ) : error ? (
        <ErrorText error={error} />
      ) : (
        <CoachAvailability slots={data} editable />
      )}
    </div>
  );
}
