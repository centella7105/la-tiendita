import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Solo pasan a la página la dirección del proyecto y la clave PÚBLICA. Nunca la secreta.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: './',
    plugins: [react()],
    define: {
      __SUPABASE_URL__: JSON.stringify(env.SUPABASE_URL),
      __SUPABASE_KEY__: JSON.stringify(env.SUPABASE_PUBLISHABLE_KEY),
    },
    server: { port: 5173, strictPort: true },
  };
});
