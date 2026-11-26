import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';
import { ChangePasswordPage } from '../features/auth/ChangePasswordPage.tsx';
import { LoginPage } from '../features/auth/LoginPage.tsx';
import { RequireLogin } from '../features/auth/RequireLogin.tsx';
import { HomePage } from '../features/home/HomePage.tsx';
import { AppLayout } from './AppLayout.tsx';
import { NotFoundPage } from './NotFoundPage.tsx';

const queryClient = new QueryClient();

/**
 * The whole app: which screen belongs to which address.
 * Everything except /login sits inside RequireLogin and the AppLayout frame.
 */
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            element={
              <RequireLogin>
                <AppLayout />
              </RequireLogin>
            }
          >
            <Route index element={<HomePage />} />
            <Route path="settings/password" element={<ChangePasswordPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
