import { createRoot } from 'react-dom/client';
import { setAuthTokenGetter } from '@workspace/api-client-react';

import App from './App';
import './index.css';

// Wire Bearer token from localStorage into every API request
setAuthTokenGetter(() => localStorage.getItem('soc_token'));

createRoot(document.getElementById('root')!).render(<App />);
