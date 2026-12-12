import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { applyFont, applyFontSize, getSavedFont, getSavedFontSize } from './lib/fontPreference';

applyFont(getSavedFont());
applyFontSize(getSavedFontSize());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
