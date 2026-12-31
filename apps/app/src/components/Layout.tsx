import { club } from '@club/shared/club';
import {
  Button,
  Card,
  Container,
  ErrorText,
  Loading,
  PageHeader,
  Shell,
  NavItem,
} from '@club/shared/ui';
import { Navigate, NavLink, Outlet } from 'react-router';

import { useMe } from '../hooks/useMe';
import { authClient } from '../lib/auth';

const notices = {
  disabled: {
    body: `Your access to the members area has been removed. Contact ${club.email} if you think this is a mistake.`,
    title: 'Access removed',
  },
  pending: {
    body: 'Thanks for signing up. A club admin will approve your access soon; reload this page to check.',
    title: 'Waiting for approval',
  },
};

/**
 * App shell for signed-in pages; redirects to /login when there's no session, and shows a notice
 * instead of the page to pending or disabled users. Child routes get the member through
 * `useOutletContext<Me>()`.
 */
export function Layout() {
  const { data: me, error, isLoading } = useMe();

  if (isLoading || error)
    return (
      <Container className="py-8">{error ? <ErrorText error={error} /> : <Loading />}</Container>
    );
  if (!me) return <Navigate to="/login" replace />;

  const signOut = async () => {
    await authClient.signOut();
    window.location.href = '/login';
  };

  return (
    <Shell
      label="Members"
      showSiteNavigation={false}
      collapseActions
      links={
        me.status === 'active' && (
          <>
            <NavItem as={NavLink} to="/" end>
              Home
            </NavItem>
            <NavItem as={NavLink} to="/coaches">
              Coaching
            </NavItem>
          </>
        )
      }
      actions={
        <>
          <span className="min-w-0 flex-1 truncate text-sm text-accent max-sm:px-3 max-sm:py-2 sm:mr-2 sm:max-lg:hidden">
            {me.email}
          </span>
          <Button variant="outline-light" size="sm" onClick={signOut}>
            Sign out
          </Button>
        </>
      }
    >
      <Container className="py-8">
        {me.status === 'active' ? (
          <Outlet context={me} />
        ) : (
          <>
            <PageHeader title={notices[me.status].title} />
            <Card>
              <p className="wrap-anywhere">{notices[me.status].body}</p>
            </Card>
          </>
        )}
      </Container>
    </Shell>
  );
}
