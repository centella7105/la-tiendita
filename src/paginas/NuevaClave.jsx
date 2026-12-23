import { useEffect, useState } from 'react';
import { supabase, miUsuario } from '../supabase.js';
import { ClaveInput } from '../ClaveInput.jsx';
import { MarcoEntrada } from './Entrar.jsx';

// Llega desde el botón del correo (#/recuperar?token_hash=...). Abre la sesión con ese código,
// muestra el nombre de usuario y deja poner una clave nueva.
export default function NuevaClave({ alTerminar }) {
  const [estado, setEstado] = useState('cargando'); // cargando | listo | malo
  const [usuario, setUsuario] = useState(null);
  const [c1, setC1] = useState('');
  const [c2, setC2] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    (async () => {
      const q = new URLSearchParams(location.hash.split('?')[1] || '');
      const token_hash = q.get('token_hash');
      history.replaceState(null, '', location.pathname + '#/recuperar'); // no dejar el código a la vista
      if (token_hash) {
        await supabase.auth.signOut({ scope: 'local' });
        const { error } = await supabase.auth.verifyOtp({ token_hash, type: 'recovery' });
        if (error) return setEstado('malo');
      }
      const u = await miUsuario();
      if (!u) return setEstado('malo');
      setUsuario(u); setEstado('listo');
    })();
  }, []);

  async function guardar(e) {
    e.preventDefault();
    setError('');
    if (c1.length < 6) return setError('La clave debe tener al menos 6 caracteres.');
    if (c1 !== c2) return setError('Las dos claves no son iguales.');
    setOcupado(true);
    const { error } = await supabase.auth.updateUser({ password: c1 });
    if (error) { setOcupado(false); return setError(/same|different/i.test(error.message)
      ? 'La clave nueva debe ser distinta de la anterior.' : 'No se pudo guardar la clave. Inténtalo de nuevo.'); }
    await supabase.rpc('clave_cambiada');
    alTerminar();
  }

  if (estado === 'cargando') return <MarcoEntrada subtitulo="Revisando el enlace…" />;
  if (estado === 'malo') return (
    <MarcoEntrada subtitulo="Enlace no válido">
      <p className="entrada-error" role="alert">Este enlace ya se usó o venció (dura 1 hora). Pide uno nuevo con "Olvidé mi nombre o mi clave".</p>
      <button className="btn btn-secundario entrada-btn" onClick={() => { location.hash = '#/'; location.reload(); }}>Ir a entrar</button>
    </MarcoEntrada>
  );
  return (
    <MarcoEntrada subtitulo="Pon tu clave nueva">
      <p className="entrada-ok">Tu nombre de usuario es <b>{usuario.nombre}</b>. Anótalo: lo usarás para entrar.</p>
      <form onSubmit={guardar} className="entrada-form">
        <label className="campo">
          <span className="campo-label">Clave nueva (mínimo 6 caracteres)</span>
          <ClaveInput value={c1} onChange={(e) => setC1(e.target.value)} required autoFocus autoComplete="new-password" />
        </label>
        <label className="campo">
          <span className="campo-label">Repite la clave nueva</span>
          <ClaveInput value={c2} onChange={(e) => setC2(e.target.value)} required autoComplete="new-password" />
        </label>
        {error && <p className="entrada-error" role="alert">{error}</p>}
        <button className="btn btn-primario entrada-btn" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar clave'}</button>
      </form>
    </MarcoEntrada>
  );
}
