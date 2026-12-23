// Prueba que la contraseña de aplicación de Gmail sirve para entrar al servidor de envío.
// Solo inicia sesión y sale: NO envía ningún correo.
import tls from 'node:tls';
import { need } from './env.mjs';
const usuario = need('GMAIL_USUARIO');
const clave = need('GMAIL_CLAVE_APP');
console.log('Formato:', /^[a-z]{16}$/.test(clave) ? 'OK (16 letras)' : `REVISAR (largo ${clave.length})`);
const s = tls.connect(465, 'smtp.gmail.com', { servername: 'smtp.gmail.com' });
let paso = 0, buf = '';
s.on('data', d => {
  buf += d; if (!/\r\n$/.test(buf) || /^\d{3}-/m.test(buf.split('\r\n').slice(-2)[0])) return;
  const linea = buf.trim().split('\r\n').pop(); buf = '';
  const codigo = linea.slice(0, 3);
  if (paso === 0) { s.write('EHLO tiendita\r\n'); paso = 1; }
  else if (paso === 1) { s.write('AUTH PLAIN ' + Buffer.from(`\0${usuario}\0${clave}`).toString('base64') + '\r\n'); paso = 2; }
  else if (paso === 2) { console.log(codigo === '235' ? 'Gmail: INICIO DE SESIÓN OK' : 'Gmail rechazó: ' + linea.replace(/\S+@\S+/g, '…')); s.write('QUIT\r\n'); paso = 3; }
  else s.end();
});
s.on('error', e => console.log('ERROR', e.message));
