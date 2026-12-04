import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import { initI18n } from './i18n';
import { initGame } from './store.ts';
import './styles/app.css';

// Module scope = runs once, even with StrictMode's double render/effects. initGame is idempotent.
initI18n();
initGame();

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
);
