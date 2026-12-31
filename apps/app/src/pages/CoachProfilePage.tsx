import { api } from '@club/shared/api';
import { ButtonLink, Card, ErrorText, Loading, PageHeader } from '@club/shared/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, useOutletContext, useParams } from 'react-router';

import type { CoachDetail } from '../../worker/schemas/coach.schema';
import type { Me } from '../hooks/useMe';

import { CoachAvailability } from '../components/CoachAvailability';

export function CoachProfilePage() {
  const me = useOutletContext<Me>();
  const { id } = useParams();
  const { data, error, isPending } = useQuery({
    queryFn: () => api<CoachDetail>(`/coaches/${encodeURIComponent(id ?? '')}`),
    queryKey: ['coach', id],
  });
  if (isPending) return <Loading />;
  if (error)
    return (
      <>
        <PageHeader title="Coach unavailable" />
        <ErrorText error={error} />
        <ButtonLink as={Link} to="/coaches">
          Back to coaches
        </ButtonLink>
      </>
    );
  return (
    <>
      <PageHeader
        title={data.name}
        action={
          <ButtonLink as={Link} to="/coaches" variant="secondary">
            Back to coaches
          </ButtonLink>
        }
      />
      <Card
        title="About"
        subtitle={`${new Intl.NumberFormat('en-GB', { currency: 'GBP', style: 'currency' }).format(data.pricePerHourPence / 100)} per hour`}
      >
        <p className="wrap-anywhere whitespace-pre-wrap">{data.description}</p>
      </Card>
      <div className="mt-6">
        <CoachAvailability viewerId={me.id} slots={data.availability} />
      </div>
    </>
  );
}
