import { api } from '@club/shared/api';
import { ButtonLink, ErrorText, Loading, PageHeader, Tabs } from '@club/shared/ui';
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
        title="My coaching"
        action={
          <ButtonLink as={Link} to="/coaches" variant="secondary">
            View coaching
          </ButtonLink>
        }
      />
      {isPending ? (
        <Loading />
      ) : error ? (
        <ErrorText error={error} />
      ) : (
        <Tabs
          label="Coach management"
          items={[
            {
              content: <BookingRequests incoming />,
              id: 'sessions',
              label: 'Sessions',
            },
            {
              content: <CoachProfileForm memberName={me.name} profile={data} />,
              id: 'profile',
              label: 'Profile',
            },
            {
              content: <ManageAvailability />,
              id: 'availability',
              label: 'Availability',
            },
          ]}
        />
      )}
    </>
  );
}
