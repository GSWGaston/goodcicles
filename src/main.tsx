import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App, { WidgetPage } from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.pathname === '/widget' ? <WidgetPage /> : <App />}
  </StrictMode>,
);
