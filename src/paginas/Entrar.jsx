import { useState } from 'react';
import { entrar, pedirRecuperacion } from '../supabase.js';
import { ClaveInput } from '../ClaveInput.jsx';

export function MarcoEntrada({ subtitulo, children }) {
  return (
    <main className="entrada">
      <div className="entrada-caja">
        <div className="entrada-cab">
          <img src="./logo.svg" alt="" className="entrada-logo" />
          <h1>La Tiendita</h1>
          <p>{subtitulo}</p>
        </div>
        {children}
      </div>
    </main>
  );
}

export default function Entrar({ aviso }) {
  const [modo, setModo] = useState('entrar'); // entrar | olvide | enviado
  const [nombre, setNombre] = useState('');
  const [clave, setClave] = useState('');
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const [sugerir, setSugerir] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  async function alEntrar(e) {
    e.preventDefault();
    setError(''); setOcupado(true);
    const r = await entrar(nombre, clave);
    setOcupado(false);
    if (r.error) { setError(r.error); setSugerir(!!r.sugerir); setClave(''); }
  }

  async function alRecuperar(e) {
    e.preventDefault();
    setError(''); setOcupado(true);
    const r = await pedirRecuperacion(texto);
    setOcupado(false);
    if (r.error) setError(r.error); else setModo('enviado');
  }

  if (modo === 'enviado') return (
    <MarcoEntrada subtitulo="Revisa tu correo">
      <p className="entrada-ok" role="status">
        Si el nombre o correo es de La Tiendita, en unos minutos te llegará un correo con tu
        <b> nombre de usuario</b> y un botón para poner una <b>clave nueva</b>. Si no aparece, revisa la carpeta de spam.
      </p>
      <button className="btn btn-secundario entrada-btn" onClick={() => { setModo('entrar'); setTexto(''); }}>Volver a entrar</button>
    </MarcoEntrada>
  );

  if (modo === 'olvide') return (
    <MarcoEntrada subtitulo="Recuperar nombre o clave">
      <form onSubmit={alRecuperar} className="entrada-form">
        <label className="campo">
          <span className="campo-label">Tu nombre de usuario o tu correo</span>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus required
            autoCapitalize="none" autoComplete="username" spellCheck={false} />
          <span className="campo-ayuda">Si olvidaste el nombre, escribe tu correo.</span>
        </label>
        {error && <p className="entrada-error" role="alert">{error}</p>}
        <button className="btn btn-primario entrada-btn" disabled={ocupado}>{ocupado ? 'Enviando…' : 'Enviarme el correo'}</button>
        <button type="button" className="btn-link entrada-link" onClick={() => { setModo('entrar'); setError(''); }}>Volver</button>
      </form>
    </MarcoEntrada>
  );

  return (
    <MarcoEntrada subtitulo="Entra con tu nombre y tu clave">
      {aviso && <p className="entrada-aviso" role="status">{aviso}</p>}
      <form onSubmit={alEntrar} className="entrada-form">
        <label className="campo">
          <span className="campo-label">Nombre de usuario</span>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus required
            autoCapitalize="none" autoComplete="username" spellCheck={false} />
        </label>
        <label className="campo">
          <span className="campo-label">Clave</span>
          <ClaveInput value={clave} onChange={(e) => setClave(e.target.value)} required autoComplete="current-password" />
        </label>
        {error && <p className="entrada-error" role="alert">{error}</p>}
        {sugerir && (
          <p className="entrada-aviso">¿No recuerdas tu clave? Pide una nueva y te llegará un correo.{' '}
            <button type="button" className="entrada-link-linea" onClick={() => { setModo('olvide'); setTexto(nombre.trim()); setError(''); setSugerir(false); }}>Pedir clave nueva</button>
          </p>
        )}
        <button className="btn btn-primario entrada-btn" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" className="btn-link entrada-link" onClick={() => { setModo('olvide'); setError(''); }}>Olvidé mi nombre o mi clave</button>
      </form>
    </MarcoEntrada>
  );
}
