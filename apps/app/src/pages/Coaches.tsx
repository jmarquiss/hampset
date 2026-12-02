import { api } from '@club/shared/api';
import { ButtonLink, Card, CardGrid, ErrorText, Loading, PageHeader } from '@club/shared/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, useOutletContext } from 'react-router';

import type { CoachProfile } from '../../worker/schemas/coach.schema';
import type { Me } from '../hooks/useMe';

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
        intro="Browse our coaches and view their availability for 1-to-1 coaching. Booking is not available yet."
        action={
          me.roles.includes('coach') && (
            <ButtonLink as={Link} to="/coach-profile">
              Edit my coach profile
            </ButtonLink>
          )
        }
      />
      {isPending ? (
        <Loading />
      ) : error ? (
        <ErrorText error={error} />
      ) : (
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
      )}
      {data?.length === 0 && <Card>No coach profiles are available yet.</Card>}
    </>
  );
}
