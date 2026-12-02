import { api } from '@club/shared/api';
import { Button, Card, ErrorText, Form, Input, Textarea, Toggle } from '@club/shared/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { CoachProfile } from '../../worker/schemas/coach.schema';

export function CoachProfileForm({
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
      await client.invalidateQueries({ queryKey: ['coach'] });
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
