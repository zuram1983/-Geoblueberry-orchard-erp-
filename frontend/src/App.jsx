import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './services/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Receiving from './pages/Receiving';
import ColdStorage from './pages/ColdStorage';
import Packing from './pages/Packing';
import Export from './pages/Export';
import Reports from './pages/Reports';
import MasterData from './pages/MasterData';
import Users from './pages/Users';

// Components
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public route */}
            <Route path="/login" element={<Login />} />

            {/* Protected routes */}
            <Route element={<Layout />}>
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/receiving"
                element={
                  <ProtectedRoute roles={['admin', 'operator', 'operator_receiving']}>
                    <Receiving />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/cold-storage"
                element={
                  <ProtectedRoute roles={['admin', 'operator', 'operator_ce']}>
                    <ColdStorage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/packing"
                element={
                  <ProtectedRoute roles={['admin', 'operator', 'operator_packing']}>
                    <Packing />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/export"
                element={
                  <ProtectedRoute roles={['admin', 'operator', 'operator_ce']}>
                    <Export />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute>
                    <Reports />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/master-data"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <MasterData />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/users"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <Users />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Catch all */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
