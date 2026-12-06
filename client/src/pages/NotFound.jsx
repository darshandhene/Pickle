import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="space-y-3 pt-16 text-center">
      <p className="text-6xl" aria-hidden="true">
        🥒
      </p>
      <h1 className="text-title">We’re in a pickle</h1>
      <p className="text-label-3">That page doesn’t exist.</p>
      <Link to="/" className="inline-block font-semibold text-pickle-700 hover:underline">
        Back home
      </Link>
    </div>
  );
}
