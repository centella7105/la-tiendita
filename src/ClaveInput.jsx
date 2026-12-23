import { useState } from 'react';

// Campo de clave con el ojo para mostrarla u ocultarla (igual que en Conteo).
export function ClaveInput(props) {
  const [ver, setVer] = useState(false);
  return (
    <div className="clave">
      <input {...props} type={ver ? 'text' : 'password'} />
      <button type="button" onClick={() => setVer((v) => !v)} tabIndex={-1}
        aria-label={ver ? 'Ocultar clave' : 'Mostrar clave'} title={ver ? 'Ocultar clave' : 'Mostrar clave'}>
        {ver ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 3l18 18" /><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
            <path d="M9.9 5.1A10.5 10.5 0 0 1 12 5c6 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s4 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
}
