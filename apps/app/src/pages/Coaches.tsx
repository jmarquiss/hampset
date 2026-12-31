import { api } from '@club/shared/api';
import { ButtonLink, Card, CardGrid, ErrorText, Loading, PageHeader, Tabs } from '@club/shared/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, useOutletContext } from 'react-router';

import type { CoachProfile } from '../../worker/schemas/coach.schema';
import type { Me } from '../hooks/useMe';

import { BookingRequests } from '../components/BookingRequests';

const money = new Intl.NumberFormat('en-GB', { currency: 'GBP', style: 'currency' });

export function Coaches() {
  const me = useOutletContext<Me>();
  const { data, error, isPending } = useQuery({
    queryFn: () => api<CoachProfile[]>('/coaches'),
    queryKey: ['coaches'],
  });
  return (
    <>
      <PageHeader
        title="Coaches"
        intro="Browse our coaches, view their availability and request 1-to-1 coaching."
        action={
          me.roles.includes('coach') && (
            <ButtonLink as={Link} to="/coach-profile">
              My Coaching
            </ButtonLink>
          )
        }
      />
      <Tabs
        label="Coaching"
        items={[
          {
            content: <BookingRequests />,
            id: 'sessions',
            label: 'Your sessions',
          },
          {
            content: <CoachList data={data} error={error} isPending={isPending} />,
            id: 'coaches',
            label: 'Coaches',
          },
        ]}
      />
    </>
  );
}

function CoachList({
  data,
  error,
  isPending,
}: {
  data: CoachProfile[] | undefined;
  error: Error | null;
  isPending: boolean;
}) {
  if (isPending) return <Loading />;
  if (error) return <ErrorText error={error} />;
  if (!data?.length) return <Card>No coach profiles are available yet.</Card>;
  return (
    <CardGrid cols={2}>
      {data.map((coach) => (
        <Card
          key={coach.id}
          href={`/coaches/${encodeURIComponent(coach.id)}`}
          title={coach.name}
          subtitle={`${money.format(coach.pricePerHourPence / 100)} per hour`}
        >
          <p className="wrap-anywhere whitespace-pre-wrap">{coach.description}</p>
        </Card>
      ))}
    </CardGrid>
  );
}
