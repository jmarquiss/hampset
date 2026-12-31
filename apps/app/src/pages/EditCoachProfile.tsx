import { api } from '@club/shared/api';
import { ButtonLink, ErrorText, Loading, PageHeader } from '@club/shared/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useOutletContext } from 'react-router';

import type { CoachProfile } from '../../worker/schemas/coach.schema';
import type { Me } from '../hooks/useMe';

import { BookingRequests } from '../components/BookingRequests';
import { CoachProfileForm } from '../components/CoachProfileForm';
import { ManageAvailability } from '../components/ManageAvailability';

export function EditCoachProfile() {
  const me = useOutletContext<Me>();
  const isCoach = me.roles.includes('coach');
  const { data, error, isPending } = useQuery({
    enabled: isCoach,
    queryFn: () => api<CoachProfile | null>('/me/coach-profile'),
    queryKey: ['coach-profile'],
  });
  if (!isCoach) return <Navigate to="/coaches" replace />;
  return (
    <>
      <PageHeader
        title="My coach profile"
        action={
          <ButtonLink as={Link} to="/coaches" variant="secondary">
            View coaches
          </ButtonLink>
        }
      />
      {isPending ? (
        <Loading />
      ) : error ? (
        <ErrorText error={error} />
      ) : (
        <>
          <CoachProfileForm memberName={me.name} profile={data} />
          <div className="mt-6">
            <BookingRequests incoming />
          </div>
          <ManageAvailability />
        </>
      )}
    </>
  );
}
