import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import './index.css';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext';
import { CurrencyProvider } from './context/CurrencyContext';
import { TimeFilterProvider } from './context/TimeFilterContext';
import { ThemeProvider } from './context/ThemeContext';
import { WalletProvider } from './context/WalletContext';

// Register service worker for PWA standalone mode (hides browser URL bar)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // SW registration is optional — app works without it
    });
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <CurrencyProvider>
          <WalletProvider>
            <TimeFilterProvider>
              <ThemeProvider>
                <App />
              </ThemeProvider>
            </TimeFilterProvider>
          </WalletProvider>
        </CurrencyProvider>
      </AuthProvider>
    </MotionConfig>
  </StrictMode>
);
