import { parseCoachingSession } from '@club/shared/coaching';
import { describe, expect, it } from 'vitest';

describe('coaching time zones', () => {
  it.each([
    { date: '2027-01-15', utc: '2027-01-15T09:00:00.000Z', zone: 'Europe/London' },
    { date: '2027-07-15', utc: '2027-07-15T08:00:00.000Z', zone: 'Europe/London' },
    { date: '2027-01-15', utc: '2027-01-15T14:00:00.000Z', zone: 'America/New_York' },
    { date: '2027-07-15', utc: '2027-07-15T13:00:00.000Z', zone: 'America/New_York' },
    { date: '2027-01-15', utc: '2027-01-15T00:00:00.000Z', zone: 'Asia/Tokyo' },
    { date: '2027-01-15', utc: '2027-01-14T20:00:00.000Z', zone: 'Pacific/Auckland' },
    { date: '2027-01-15', utc: '2027-01-15T03:15:00.000Z', zone: 'Asia/Kathmandu' },
  ])('resolves 09:00 in $zone on $date to an exact UTC instant', ({ date, utc, zone }) => {
    const session = parseCoachingSession(date, '09:00', '10:00', zone);
    expect(session.error).toBeNull();
    if (session.error !== null) throw new Error(session.error);
    expect(session.startsAt.toISOString()).toBe(utc);
    expect(session.endsAt.getTime() - session.startsAt.getTime()).toBe(3600000);
  });

  it.each([
    { date: '2027-03-28', end: '02:00', start: '01:00', zone: 'Europe/London' },
    { date: '2027-10-31', end: '02:00', start: '01:00', zone: 'Europe/London' },
    { date: '2027-03-14', end: '03:00', start: '02:00', zone: 'America/New_York' },
    { date: '2027-11-07', end: '02:00', start: '01:00', zone: 'America/New_York' },
  ])('rejects missing or repeated local times in $zone on $date', ({ date, end, start, zone }) => {
    expect(parseCoachingSession(date, start, end, zone).error).toContain('clocks change');
  });

  it('uses elapsed time across clock changes to enforce the four-hour limit', () => {
    expect(parseCoachingSession('2027-10-31', '00:00', '04:00', 'Europe/London').error).toBe(
      'Sessions must last between 30 minutes and 4 hours.',
    );
  });
});
