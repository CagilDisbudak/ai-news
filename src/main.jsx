import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import { PreferencesProvider } from './context/PreferencesContext';
import { NewsProvider } from './context/NewsContext';
import { MarketProvider } from './context/MarketContext';
import { TranslationProvider } from './context/TranslationContext';
import './index.css';

// HashRouter: GitHub Pages sunucu tarafı yönlendirme desteklemediği için.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <PreferencesProvider>
        <NewsProvider>
          <MarketProvider>
            <TranslationProvider>
              <App />
            </TranslationProvider>
          </MarketProvider>
        </NewsProvider>
      </PreferencesProvider>
    </HashRouter>
  </React.StrictMode>
);
