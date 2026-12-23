// Crea las 2 cuentas de La Tiendita (una sola vez). Cada cuenta usa un correo interno SECRETO
// (variante "+" del correo real, que Gmail entrega en la misma bandeja). La clave inicial es
// al azar y nadie la conoce: cada persona pone la suya con el correo de recuperación.
import crypto from 'node:crypto';
import pg from 'pg';
import { need, conexionBase } from './env.mjs';
const cuentas = [
  { nombre: 'centella', visible: 'centella', real: need('CORREO_CENTELLA') },
  { nombre: 'agape',    visible: 'Danaes',   real: need('CORREO_AGAPE') },
];
const url = need('SUPABASE_URL'), secreta = need('SUPABASE_SECRET_KEY');
const h = { apikey: secreta, Authorization: `Bearer ${secreta}`, 'Content-Type': 'application/json' };
const c = new pg.Client(conexionBase()); await c.connect();
await c.query(`insert into interno.ajustes values ('url',$1),('llave_publica',$2)
  on conflict (clave) do update set valor = excluded.valor`, [url, need('SUPABASE_PUBLISHABLE_KEY')]);
for (const k of cuentas) {
  const ya = await c.query('select 1 from public.usuarios where nombre=$1', [k.nombre]);
  if (ya.rowCount) { console.log(k.nombre, ': ya existía'); continue; }
  const [usr, dom] = k.real.split('@');
  const interno = `${usr}+${k.nombre}-${crypto.randomBytes(6).toString('hex')}@${dom}`;
  const r = await fetch(`${url}/auth/v1/admin/users`, { method: 'POST', headers: h, body: JSON.stringify({
    email: interno, password: crypto.randomBytes(24).toString('base64url'), email_confirm: true,
    user_metadata: { nombre: k.nombre, nombre_visible: k.visible } }) });
  const j = await r.json();
  if (!r.ok) { console.log(k.nombre, ': ERROR', r.status, j.msg || j.message); continue; }
  await c.query('insert into public.usuarios (id, nombre, nombre_visible) values ($1,$2,$3)', [j.id, k.nombre, k.visible]);
  await c.query('insert into interno.recuperacion values ($1,$2)', [j.id, k.real]);
  console.log(k.nombre, ': creada');
}
const t = await c.query(`select u.nombre, u.nombre_visible, u.cambiar_clave, a.email_confirmed_at is not null conf,
  a.email like '%+%-%' secreto from public.usuarios u join auth.users a on a.id=u.id order by 1`);
console.table(t.rows);
await c.end();
