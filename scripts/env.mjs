// Lee los datos privados de .env.local (nunca se suben a GitHub).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ruta = fileURLToPath(new URL('../.env.local', import.meta.url));
export const env = Object.fromEntries(
  readFileSync(ruta, 'utf8').split(/\r?\n/)
    .map((l) => l.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean)
    .map((m) => [m[1], m[2].trim()]),
);

export function need(k) {
  if (!env[k]) throw new Error(`Falta ${k} en .env.local`);
  return env[k];
}

/** Datos para conectarse a la base (la contraseña va aparte para no tener problemas con símbolos). */
export function conexionBase() {
  const u = new URL(need('SUPABASE_DB_URL'));
  return {
    host: u.hostname, port: Number(u.port || 5432), database: u.pathname.slice(1),
    user: decodeURIComponent(u.username), password: need('SUPABASE_DB_PASSWORD'),
    ssl: { rejectUnauthorized: false },
  };
}
