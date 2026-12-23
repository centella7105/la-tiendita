import { useEffect, useState } from 'react';
import { supabase, miUsuario } from './supabase.js';
import Entrar from './paginas/Entrar.jsx';
import NuevaClave from './paginas/NuevaClave.jsx';

function ruta() { return location.hash.replace(/^#/, '').split('?')[0] || '/'; }

export default function App() {
  const [cargando, setCargando] = useState(true);
  const [usuario, setUsuario] = useState(null);
  const [pagina, setPagina] = useState(ruta());

  async function revisar() {
    setUsuario(await miUsuario());
    setCargando(false);
  }

  useEffect(() => {
    const alCambiarHash = () => setPagina(ruta());
    window.addEventListener('hashchange', alCambiarHash);
    if (ruta() !== '/recuperar') revisar(); else setCargando(false);
    const { data } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT') setTimeout(revisar, 0);
    });
    return () => { window.removeEventListener('hashchange', alCambiarHash); data.subscription.unsubscribe(); };
  }, []);

  async function salir() {
    await supabase.auth.signOut();
    setUsuario(null);
  }

  if (cargando) return null;

  if (pagina === '/recuperar' || usuario?.cambiar_clave) {
    return <NuevaClave alTerminar={() => { location.hash = '#/'; revisar(); }} />;
  }

  if (!usuario) return <Entrar />;

  // Panel provisorio: aquí irán Productos y Clientes (siguiente paso).
  return (
    <main className="entrada">
      <div className="entrada-caja" style={{ textAlign: 'center' }}>
        <img src="./logo.svg" alt="" className="entrada-logo" />
        <h1>Hola, {usuario.nombre_visible}</h1>
        <p style={{ margin: '8px 0 18px', color: 'var(--gris-600)' }}>Entraste bien a La Tiendita.</p>
        <button className="btn btn-secundario entrada-btn" onClick={salir}>Cerrar sesión</button>
      </div>
    </main>
  );
}
