import { parseZonedDateTime } from '@internationalized/date';

export const COACHING_TIME_STEP_MINUTES = 15;
export const COACHING_MIN_DURATION_MINUTES = 30;
export const COACHING_MAX_DURATION_MINUTES = 240;

/** Resolve local form values into exact instants before sending UTC timestamps to the API. */
export function parseCoachingSession(
  date: string,
  start: string,
  end: string,
  timeZone: string,
): { endsAt: Date; error: null; startsAt: Date } | { error: string } {
  if (!date || !start || !end) return { error: 'Choose a session date, start time and end time.' };
  try {
    const startsAt = parseZonedDateTime(`${date}T${start}[${timeZone}]`, 'reject').toDate();
    const endsAt = parseZonedDateTime(`${date}T${end}[${timeZone}]`, 'reject').toDate();
    const error = coachingSessionError(startsAt, endsAt);
    return error ? { error } : { endsAt, error: null, startsAt };
  } catch {
    return {
      error:
        'This time is unavailable or ambiguous because the clocks change. Choose another time.',
    };
  }
}

/** Shared rules for the editor and API; returns a message suitable for displaying to a coach. */
export function coachingSessionError(startsAt: Date, endsAt: Date): null | string {
  const duration = (endsAt.getTime() - startsAt.getTime()) / 60000;
  if (!Number.isFinite(duration)) return 'Choose a session date, start time and end time.';
  if (duration <= 0) return 'End time must be after start time.';
  if (duration < COACHING_MIN_DURATION_MINUTES || duration > COACHING_MAX_DURATION_MINUTES) {
    return 'Sessions must last between 30 minutes and 4 hours.';
  }
  if (
    duration % COACHING_TIME_STEP_MINUTES !== 0 ||
    [startsAt, endsAt].some(
      (time) =>
        time.getUTCMinutes() % COACHING_TIME_STEP_MINUTES !== 0 ||
        time.getUTCSeconds() !== 0 ||
        time.getUTCMilliseconds() !== 0,
    )
  ) {
    return 'Choose start and end times in 15-minute increments (for example, 09:00 or 09:15).';
  }
  return null;
}
