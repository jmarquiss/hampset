import { ButtonLink, Container, NavItem, PageHeader, Shell } from '@club/shared/ui';

import { AuditList } from './components/AuditList';
import { MemberTable } from './components/MemberTable';

/** The admin dashboard: approve sign-ups to the members app and manage existing members. */
export function App() {
  return (
    <Shell
      label="Admin"
      showSiteNavigation={false}
      collapseActions
      links={
        <NavItem href="/" aria-current="page">
          Home
        </NavItem>
      }
      actions={
        // Ends the Cloudflare Access session.
        <ButtonLink href="/cdn-cgi/access/logout" variant="outline-light" size="sm">
          Sign out
        </ButtonLink>
      }
    >
      <Container className="space-y-8 py-8">
        <PageHeader title="Admin dashboard" />
        <MemberTable />
        <AuditList />
      </Container>
    </Shell>
  );
}
