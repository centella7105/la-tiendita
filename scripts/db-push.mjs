// Aplica a la base las migraciones de supabase/migrations que todavía no se han aplicado (en orden, cada una completa o nada).
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';
import { conexionBase } from './env.mjs';

const carpeta = new URL('../supabase/migrations/', import.meta.url);
const c = new pg.Client(conexionBase());
await c.connect();
await c.query(`create schema if not exists interno;
  create table if not exists interno.migraciones (nombre text primary key, aplicada_en timestamptz not null default now());
  revoke all on schema interno from public, anon, authenticated;`);
const hechas = new Set((await c.query('select nombre from interno.migraciones')).rows.map((r) => r.nombre));
const archivos = readdirSync(carpeta).filter((f) => f.endsWith('.sql')).sort();
let n = 0;
for (const f of archivos) {
  if (hechas.has(f)) continue;
  process.stdout.write(`Aplicando ${f}... `);
  try {
    await c.query('begin');
    await c.query(readFileSync(new URL(f, carpeta), 'utf8'));
    await c.query('insert into interno.migraciones (nombre) values ($1)', [f]);
    await c.query('commit');
    console.log('OK');
    n++;
  } catch (e) {
    await c.query('rollback');
    console.log('ERROR\n' + e.message);
    await c.end();
    process.exit(1);
  }
}
console.log(n ? `${n} migración(es) aplicada(s).` : 'La base ya estaba al día.');
await c.end();
