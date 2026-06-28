import { defineConfig, loadEnv } from 'vite';
import aurelia from '@aurelia/vite-plugin';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendTarget = env.VITE_API_URL || 'http://localhost:5000';

  return {
    plugins: [aurelia(), tailwindcss()],
    // The Aurelia plugin pairs each component with its .html and injects a @customElement(...)
    // decorator. By default Vite only runs esbuild on .ts/.tsx/.jsx, so decorator syntax in our
    // plain .js source reaches the browser untransformed in dev (SyntaxError "Invalid or unexpected
    // token"). Telling esbuild to process src/*.js with the TS loader + experimentalDecorators makes
    // the dev server transpile the decorators exactly like the production build does.
    esbuild: {
      // Vite's esbuild plugin excludes .js by default, so we must override BOTH include and exclude
      // to get our plain-JS source transpiled (loader 'ts' so the injected @customElement decorator
      // is lowered to JS the browser understands — matching what the production build already does).
      include: /\.[jt]s$/,
      exclude: /node_modules/,
      loader: 'ts',
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
      proxy: {
        '/api': { target: backendTarget, changeOrigin: true },
        '/hubs': { target: backendTarget, changeOrigin: true, ws: true },
      },
    },
  };
});
