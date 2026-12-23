import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/geist';
import './styles.css';
import './entrada.css';
import App from './App.jsx';

// No dejar que otra página "envuelva" la app (protección básica; GitHub Pages no permite más).
if (window.top !== window.self) window.top.location = window.self.location;

createRoot(document.getElementById('root')).render(<App />);
