import { Outlet } from 'react-router-dom';
import { Button, Card, Spinner } from './ui.jsx';

export default function BackendRoutes({ status, retry }) {
  if (status === 'ready') return <Outlet />;
  if (status === 'starting') {
    return (
      <div className="flex min-h-48 items-center justify-center gap-3 text-pickle-700" role="status">
        <Spinner />
        <span>Starting the server…</span>
      </div>
    );
  }
  return (
    <Card className="mx-auto max-w-md space-y-4 text-center">
      <h1 className="text-4xl">The server is taking longer than expected</h1>
      <p className="text-label-3">Try connecting again when you’re ready.</p>
      <Button onClick={retry}>Try again</Button>
    </Card>
  );
}
