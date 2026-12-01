import { api } from '@club/shared/api';
import {
  Button,
  ButtonLink,
  Card,
  CardGrid,
  ErrorText,
  Form,
  Input,
  Loading,
  Textarea,
  Toggle,
} from '@club/shared/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, useOutletContext } from 'react-router';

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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl text-brand">Coaches</h1>
        {me.roles.includes('coach') && (
          <ButtonLink as={Link} to="/coach-profile" className="ml-auto">
            Edit my coach profile
          </ButtonLink>
        )}
      </div>
      <p className="mb-6 text-muted">
        Browse the coaches at the club who are available to book for 1-to-1 coaching sessions.
      </p>
      {isPending ? (
        <Loading />
      ) : error ? (
        <ErrorText error={error} />
      ) : (
        <CardGrid cols={2}>
          {data.map((coach) => (
            <Card
              key={coach.id}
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

function CoachProfileForm({
  memberName,
  profile,
}: {
  memberName: string;
  profile: CoachProfile | null;
}) {
  const client = useQueryClient();
  const [name, setName] = useState(profile?.name ?? memberName);
  const [description, setDescription] = useState(profile?.description ?? '');
  const [isVisible, setIsVisible] = useState(profile?.isVisible ?? true);
  const [price, setPrice] = useState(profile ? (profile.pricePerHourPence / 100).toFixed(2) : '');
  const save = useMutation({
    mutationFn: () =>
      api<CoachProfile>('/me/coach-profile', {
        body: { description, isVisible, name, pricePerHourPence: Math.round(Number(price) * 100) },
        method: 'PUT',
      }),
    onSuccess: async (saved) => {
      client.setQueryData(['coach-profile'], saved);
      await client.invalidateQueries({ queryKey: ['coaches'] });
    },
  });
  return (
    <Card className="max-w-2xl">
      <p className="mb-6">
        You can hide your profile while you are unavailable and show it again later.
      </p>
      <Form
        busy={save.isPending}
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <Input
          label="Name"
          required
          maxLength={100}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            save.reset();
          }}
        />
        <Textarea
          label="Description"
          required
          maxLength={5000}
          rows={6}
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            save.reset();
          }}
        />
        <Input
          label="Price per hour (£)"
          type="number"
          min="0"
          max="100000"
          step="0.01"
          required
          value={price}
          onChange={(event) => {
            setPrice(event.target.value);
            save.reset();
          }}
        />
        <Toggle
          checked={isVisible}
          onChange={(event) => {
            setIsVisible(event.target.checked);
            save.reset();
          }}
        >
          Show my profile in the coaches list
        </Toggle>
        {save.error && <ErrorText error={save.error} />}
        <div className="flex items-center gap-3">
          <Button type="submit">{save.isPending ? 'Saving…' : 'Save profile'}</Button>
          <p role="status" className="min-w-0 text-sm">
            {save.isSuccess ? 'Coach profile saved.' : '\u00a0'}
          </p>
        </div>
      </Form>
    </Card>
  );
}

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
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl text-brand">My coach profile</h1>
        <ButtonLink as={Link} to="/coaches" variant="secondary" className="ml-auto">
          View coaches
        </ButtonLink>
      </div>
      {isPending ? (
        <Loading />
      ) : error ? (
        <ErrorText error={error} />
      ) : (
        <CoachProfileForm memberName={me.name} profile={data} />
      )}
    </>
  );
}
