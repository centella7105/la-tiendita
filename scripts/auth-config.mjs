// Lee (o cambia) la configuración de inicio de sesión de Supabase con la llave temporal.
// Uso: node scripts/auth-config.mjs            -> muestra la configuración (sin secretos)
//      node scripts/auth-config.mjs cambios.json -> aplica los cambios del archivo
import fs from 'node:fs';
import { need } from './env.mjs';
const ref = new URL(need('SUPABASE_URL')).hostname.split('.')[0];
const url = `https://api.supabase.com/v1/projects/${ref}/config/auth`;
const h = { Authorization: `Bearer ${need('SUPABASE_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' };
const archivo = process.argv[2];
let r;
if (archivo) {
  const cambios = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  if (cambios.smtp_pass === '$GMAIL') cambios.smtp_pass = need('GMAIL_CLAVE_APP');
  for (const k of ['smtp_user', 'smtp_admin_email']) if (cambios[k] === '$GMAIL_USUARIO') cambios[k] = need('GMAIL_USUARIO');
  r = await fetch(url, { method: 'PATCH', headers: h, body: JSON.stringify(cambios) });
} else r = await fetch(url, { headers: h });
const j = await r.json().catch(() => ({}));
console.log('Estado:', r.status);
if (!r.ok) { console.log(JSON.stringify(j).slice(0, 400)); process.exit(1); }
const ver = Object.keys(j).filter(k => /^(site_url|uri_allow_list|disable_signup|password_min_length|password_required|external_email|mailer_autoconfirm|mailer_secure|smtp_(host|port|user|admin_email|sender_name|max)|rate_limit_email|mailer_subjects_recovery|mailer_otp_exp|security_)/.test(k));
for (const k of ver.sort()) console.log(k.padEnd(40), JSON.stringify(j[k]));
console.log('Plantilla recuperación:', j.mailer_templates_recovery_content ? `${j.mailer_templates_recovery_content.length} caracteres` : '(por defecto)');
