import '@fontsource-variable/inter/opsz.css';
import './styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { AuthProvider } from './context/AuthProvider';
import { ToastProvider } from './context/ToastProvider';
import { router } from './routes/router';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

// Toasts wrap auth so AuthProvider can announce "session expired".
createRoot(root).render(
  <StrictMode>
    <ToastProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ToastProvider>
  </StrictMode>,
);
