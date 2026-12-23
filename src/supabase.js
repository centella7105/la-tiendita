import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(__SUPABASE_URL__, __SUPABASE_KEY__, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

// Entrar con nombre de usuario + clave. Primero la base revisa el bloqueo por intentos
// y la clave; solo si está bien entrega el correo interno para abrir la sesión.
export async function entrar(nombre, clave) {
  const { data, error } = await supabase.rpc('entrar', { p_nombre: nombre, p_clave: clave });
  if (error) return { error: 'No se pudo conectar. Revisa tu internet e inténtalo de nuevo.' };
  if (!data.ok) {
    if (data.fallos >= 3) return { error: 'Nombre o clave incorrectos.', sugerir: true };
    return { error: 'Nombre o clave incorrectos.' };
  }
  const r = await supabase.auth.signInWithPassword({ email: data.correo, password: clave });
  if (r.error) return { error: 'Nombre o clave incorrectos.' };
  return { ok: true };
}

export async function pedirRecuperacion(texto) {
  const { data, error } = await supabase.rpc('pedir_recuperacion', { p_texto: texto });
  if (error) return { error: 'No se pudo conectar. Revisa tu internet e inténtalo de nuevo.' };
  if (!data.ok) return { error: 'Hiciste muchos pedidos seguidos. Espera una hora y vuelve a intentarlo.' };
  return { ok: true };
}

// Los datos de la persona que entró (nombre, nombre visible, si debe poner clave).
export async function miUsuario() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('usuarios').select('nombre, nombre_visible, cambiar_clave').eq('id', user.id).single();
  return data;
}
