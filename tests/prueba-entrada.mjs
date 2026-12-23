// Prueba de punta a punta de la entrada con una cuenta TEMPORAL "prueba" (se borra al final).
// No toca las cuentas reales ni envía correos. Uso: node tests/prueba-entrada.mjs (con la app encendida).
import crypto from 'node:crypto';
import pg from 'pg';
import { chromium } from 'playwright';
import { need, conexionBase } from '../scripts/env.mjs';
const S = process.argv[2] || '.';
const url = need('SUPABASE_URL'), sec = need('SUPABASE_SECRET_KEY');
const h = { apikey: sec, Authorization: `Bearer ${sec}`, 'Content-Type': 'application/json' };
const db = new pg.Client(conexionBase()); await db.connect();
const correo = `prueba+${crypto.randomBytes(4).toString('hex')}@example.com`;
let id;
const ok = (c, m) => console.log(c ? '✔' : '✘', m);
try {
  let r = await fetch(`${url}/auth/v1/admin/users`, { method: 'POST', headers: h, body: JSON.stringify({
    email: correo, password: crypto.randomBytes(18).toString('hex'), email_confirm: true,
    user_metadata: { nombre: 'prueba', nombre_visible: 'Prueba' } }) });
  id = (await r.json()).id;
  await db.query("insert into public.usuarios (id, nombre, nombre_visible) values ($1,'prueba','Prueba')", [id]);
  r = await fetch(`${url}/auth/v1/admin/generate_link`, { method: 'POST', headers: h, body: JSON.stringify({ type: 'recovery', email: correo }) });
  const token = (await r.json()).hashed_token;

  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1366, height: 690 } });
  const foto = (n) => p.screenshot({ path: `${S}/${n}.png` });
  await p.goto('http://localhost:5173/');
  await p.getByText('Entra con tu nombre').waitFor(); await foto('1-entrar');

  // Clave nueva desde el "correo"
  await p.goto(`http://localhost:5173/#/recuperar?token_hash=${token}&type=recovery`);
  await p.getByText('Pon tu clave nueva').waitFor();
  ok(await p.getByText('prueba', { exact: true }).isVisible(), 'muestra el nombre de usuario');
  ok(!p.url().includes('token_hash'), 'el código del enlace no queda a la vista');
  const claves = p.locator('input[type=password]');
  await claves.nth(0).fill('abc12'); await claves.nth(1).fill('abc12'); await p.getByText('Guardar clave').click();
  ok(await p.getByText('al menos 6').isVisible(), 'rechaza clave de 5');
  await claves.nth(0).fill('abc123'); await claves.nth(1).fill('abc124'); await p.getByText('Guardar clave').click();
  ok(await p.getByText('no son iguales').isVisible(), 'avisa si no coinciden');
  await p.getByLabel('Mostrar clave').first().click(); await foto('2-clave-nueva');
  await claves.nth(0).fill('abc123'); await p.locator('input').nth(1).fill('abc123'); await p.getByText('Guardar clave').click();
  await p.getByText('Hola, Prueba').waitFor(); ok(true, 'clave guardada y entra');
  ok((await db.query('select cambiar_clave from public.usuarios where id=$1', [id])).rows[0].cambiar_clave === false, 'marca clave puesta');

  // Enlace usado dos veces
  await p.getByText('Cerrar sesión').click(); await p.getByText('Entra con tu nombre').waitFor();
  await p.goto(`http://localhost:5173/#/recuperar?token_hash=${token}&type=recovery`); await p.reload();
  await p.getByText('Enlace no válido').waitFor(); ok(true, 'el enlace no sirve dos veces');
  await p.goto('http://localhost:5173/#/'); await p.reload();

  // Entrar bien (con mayúsculas y espacios en el nombre)
  await p.getByLabel('Nombre de usuario').fill(' Prueba '); await p.locator('input[type=password]').fill('abc123');
  await p.getByRole('button', { name: 'Entrar' }).click();
  await p.getByText('Hola, Prueba').waitFor(); ok(true, 'entra con nombre y clave'); await foto('3-dentro');
  await p.getByText('Cerrar sesión').click();

  // Clave mala x4 -> NO se bloquea; desde el 3.º sugiere pedir clave nueva
  for (let i = 1; i <= 4; i++) {
    await p.getByLabel('Nombre de usuario').fill('prueba'); await p.locator('input[type=password]').fill('mala' + i);
    await p.getByRole('button', { name: 'Entrar' }).click();
    await p.locator('.entrada-error').waitFor();
    await p.waitForFunction(() => !document.querySelector('.entrada-btn')?.disabled);
    if (i === 2) ok(!(await p.getByText('Pedir clave nueva').isVisible()), 'con 2 fallos todavía no sugiere');
  }
  ok(await p.getByText('Pedir clave nueva').isVisible(), 'desde 3 fallos sugiere pedir clave nueva');
  await foto('4-sugerencia');
  await p.getByLabel('Nombre de usuario').fill('prueba'); await p.locator('input[type=password]').fill('abc123');
  await p.getByRole('button', { name: 'Entrar' }).click();
  await p.getByText('Hola, Prueba').waitFor(); ok(true, 'tras 4 fallos entra igual con la clave buena (sin bloqueo)');
  await p.getByText('Cerrar sesión').click();
  await p.getByLabel('Nombre de usuario').fill('prueba'); await p.locator('input[type=password]').fill('mala');
  await p.getByRole('button', { name: 'Entrar' }).click(); await p.locator('.entrada-error').waitFor();
  ok(!(await p.getByText('Pedir clave nueva').isVisible()), 'al entrar bien, la cuenta de fallos vuelve a 0');

  // Pantalla "olvidé" (con nombre inexistente: no envía nada)
  await p.getByText('Olvidé mi nombre o mi clave').click(); await foto('5-olvide');
  await p.locator('input').fill('nadie-existe'); await p.getByText('Enviarme el correo').click();
  await p.getByText('Revisa tu correo').waitFor(); await foto('6-enviado');

  // Celular
  await p.setViewportSize({ width: 390, height: 780 }); await p.goto('http://localhost:5173/'); await p.reload();
  await p.getByText('Entra con tu nombre').waitFor(); await foto('7-celular');
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth); ok(ancho <= 390, 'sin desplazamiento lateral en celular');
  await b.close();
} finally {
  if (id) {
    await db.query('delete from public.usuarios where id=$1', [id]);
    await fetch(`${url}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: h });
    await db.query("delete from public.auditoria where registro_id in ($1, 'cuenta:prueba', 'recuperacion') or (tabla='usuarios' and (antes->>'nombre'='prueba' or despues->>'nombre'='prueba'))", [id]);
  }
  await db.query("delete from public.bloqueos where clave in ('cuenta:prueba') or clave like 'ip:%' or clave like 'recup-ip:%'");
  console.log('Cuenta de prueba borrada; quedan:', (await db.query('select string_agg(nombre, \', \') n from public.usuarios')).rows[0].n);
  await db.end();
}
