import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import App from './app/App.jsx';
import { AuthProvider } from './context/AuthContext';
import { DialogoProvider } from './context/DialogoContext';
import { aplicarTemaGuardado } from './hooks/useTema';

aplicarTemaGuardado();

// DialogoProvider va afuera de todo: cualquier context o pantalla
// (incluido JornadaActivaProvider) puede usar alerta/confirmar/notificar.
createRoot(document.getElementById('root')).render(
  <DialogoProvider>
    <AuthProvider>
      <App />
    </AuthProvider>
  </DialogoProvider>
);