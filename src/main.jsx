import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ItineraryProvider } from './data/store.jsx';
import App from './App.jsx';
import './styles/tokens.css';
import './index.css';
import './styles/design.css';
import { AccountProvider } from './data/account.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* Commit navigation immediately; only the page body waits for lazy modules. */}
    <BrowserRouter useTransitions={false}>
      <AccountProvider><ItineraryProvider>
        <App />
      </ItineraryProvider></AccountProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
