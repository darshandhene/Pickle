import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import BackendRoutes from './components/BackendRoutes.jsx';
import { PageSpinner } from './components/ui.jsx';
import { useAuth } from './lib/auth.jsx';
import Home from './pages/Home.jsx';
import AuthPage from './pages/AuthPage.jsx';
import CreateRoom from './pages/CreateRoom.jsx';
import Join from './pages/Join.jsx';
import RoomPage from './pages/room/RoomPage.jsx';
import History from './pages/History.jsx';
import Profile from './pages/Profile.jsx';
import NotFound from './pages/NotFound.jsx';

function RequireUser({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <PageSpinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return children;
}

export default function App({ backend, retryBackend }) {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route element={<BackendRoutes status={backend} retry={retryBackend} />}>
          <Route path="login" element={<AuthPage mode="login" />} />
          <Route path="register" element={<AuthPage mode="register" />} />
          <Route path="new" element={<RequireUser><CreateRoom /></RequireUser>} />
          <Route path="join" element={<Join />} />
          <Route path="join/:code" element={<Join />} />
          <Route path="room/:code" element={<RoomPage />} />
          <Route path="history" element={<RequireUser><History /></RequireUser>} />
          <Route path="profile" element={<RequireUser><Profile /></RequireUser>} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
