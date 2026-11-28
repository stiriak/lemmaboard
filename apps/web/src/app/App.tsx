import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';
import { queryClient } from '../api/queryClient.ts';
import { ChangePasswordPage } from '../features/auth/ChangePasswordPage.tsx';
import { LoginPage } from '../features/auth/LoginPage.tsx';
import { RequireLogin } from '../features/auth/RequireLogin.tsx';
import { BookshelfPage } from '../features/bookshelf/BookshelfPage.tsx';
import { PenSettingsPage } from '../features/ink/PenSettingsPage.tsx';
import { LayoutSettingsPage } from '../features/layout/LayoutSettingsPage.tsx';
import { PaperSettingsPage } from '../features/paper/PaperSettingsPage.tsx';
import { TagsPage } from '../features/tags/TagsPage.tsx';
import { TrashPage } from '../features/trash/TrashPage.tsx';
import { NotebookRedirect } from '../features/workspace/NotebookRedirect.tsx';
import { WorkspacePage } from '../features/workspace/WorkspacePage.tsx';
import { ToastProvider } from '../shared/Toast.tsx';
import { AppLayout } from './AppLayout.tsx';
import { NotFoundPage } from './NotFoundPage.tsx';

/**
 * The whole app: which screen belongs to which address.
 * Everything except /login sits inside RequireLogin and the AppLayout frame.
 */
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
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
              <Route index element={<BookshelfPage />} />
              <Route path="notebook/:notebookId" element={<NotebookRedirect />} />
              <Route path="page/:pageId" element={<WorkspacePage />} />
              <Route path="tags" element={<TagsPage />} />
              <Route path="tags/:tagId" element={<TagsPage />} />
              <Route path="settings/layout" element={<LayoutSettingsPage />} />
              <Route path="settings/pen" element={<PenSettingsPage />} />
              <Route path="settings/paper" element={<PaperSettingsPage />} />
              <Route path="settings/trash" element={<TrashPage />} />
              <Route path="settings/password" element={<ChangePasswordPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}
