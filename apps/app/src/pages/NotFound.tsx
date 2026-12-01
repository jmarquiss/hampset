import { PageHeader, TextLink } from '@club/shared/ui';
import { Link } from 'react-router';

/** Shown for unknown routes inside the signed-in app. */
export function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" />
      <TextLink as={Link} to="/">
        Back to the members area
      </TextLink>
    </>
  );
}
