import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';
import { checkAccRedirect } from './services/accRedirect';

// If redirecting to ACC Portal, don't mount React
if (!checkAccRedirect()) {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

