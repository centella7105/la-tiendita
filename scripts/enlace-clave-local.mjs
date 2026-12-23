// Abre en este computador la página "Poner clave nueva" para una cuenta, SIN enviar correo.
// Sirve mientras la app no está publicada. Uso: node scripts/enlace-clave-local.mjs centella
import { exec } from 'node:child_process';
import pg from 'pg';
import { need, conexionBase } from './env.mjs';
const nombre = process.argv[2];
const db = new pg.Client(conexionBase()); await db.connect();
const r = await db.query('select a.email from public.usuarios u join auth.users a on a.id=u.id where u.nombre=$1', [nombre]);
await db.end();
if (!r.rowCount) { console.log('No existe la cuenta', nombre); process.exit(1); }
const sec = need('SUPABASE_SECRET_KEY');
const res = await fetch(`${need('SUPABASE_URL')}/auth/v1/admin/generate_link`, { method: 'POST',
  headers: { apikey: sec, Authorization: `Bearer ${sec}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ type: 'recovery', email: r.rows[0].email }) });
const j = await res.json();
if (!j.hashed_token) { console.log('Error', res.status); process.exit(1); }
exec(`powershell -NoProfile -Command "Start-Process 'http://localhost:5173/#/recuperar?token_hash=${j.hashed_token}&type=recovery'"`);
console.log('Página abierta para', nombre, '(el enlace sirve 1 hora y una sola vez)');
