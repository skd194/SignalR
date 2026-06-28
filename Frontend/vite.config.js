import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendTarget = env.VITE_API_URL || 'http://localhost:5000';

  return {
    server: {
      host: '0.0.0.0',
      port: 5173,
      proxy: {
        '/api': backendTarget,
        '/hubs': backendTarget,
      },
    },
  };
});
