import { club } from '@club/shared/club';
import { Card, CardGrid, PageHeader } from '@club/shared/ui';
import { siteUrl } from '@club/shared/urls';
import { useOutletContext } from 'react-router';

import type { Me } from '../hooks/useMe';

import { BookingRequests } from '../components/BookingRequests';

const links = [
  {
    body: 'See upcoming matches and scorecards on Play-Cricket.',
    href: club.playCricketUrl,
    title: 'Fixtures and results',
  },
  {
    body: 'News, club information and how to find us.',
    href: siteUrl,
    title: 'Club website',
  },
  {
    body: club.email,
    href: `mailto:${club.email}`,
    title: 'Contact the club',
  },
];

/** Landing page for signed-in members. */
export function Home() {
  const me = useOutletContext<Me>();
  const firstName = me.name.trim().split(/\s+/)[0];

  return (
    <>
      <PageHeader title={firstName ? `Welcome, ${firstName}` : 'Welcome'} />
      <Card className="mb-6">
        <p>
          This is the new {club.shortName} members area. It's just getting started, and more
          features will appear here soon.
        </p>
      </Card>
      <div className="mb-6">
        <BookingRequests />
      </div>
      <CardGrid>
        {links.map((link) => (
          <Card key={link.title} title={link.title} subtitle={link.body} href={link.href} />
        ))}
      </CardGrid>
    </>
  );
}
