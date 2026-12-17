import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Google Maps Platform demo-key quota/auth monitoring
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};
const origError = console.error;
console.error = (...args: unknown[]) => {
  origError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

// Apply saved theme immediately before initial render
try {
  const savedTheme = localStorage.getItem('svms-theme');
  if (savedTheme === 'dark') {
    document.documentElement.classList.add('dark');
  }
} catch {
  // Ignore storage restrictions
}

createRoot(document.getElementById('root')!).render(<App />);
