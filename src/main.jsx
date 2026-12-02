import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ItineraryProvider } from './data/store.jsx';
import App from './App.jsx';
import './styles/tokens.css';
import './index.css';
import './styles/Experience.css';
import './styles/Services.css';
import './styles/TravelDesign.css';
import './styles/Expedition.css';
import './styles/WholeSiteDesign.css';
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
