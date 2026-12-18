import { defineConfig, loadEnv, type PluginOption } from 'vite';
import react from '@vitejs/plugin-react';
import { prototypeGraphFixturePlugin } from './mockdata/viteFixturePlugin';

export default defineConfig(({ mode, command, isPreview }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  const plugins: PluginOption[] = [react()];
  if (command === 'serve' && !isPreview && env.VITE_USE_MOCK_API === 'true') {
    plugins.push(prototypeGraphFixturePlugin());
  }
  return {
    plugins,
    server: {
      port: 5173,
      fs: { allow: ['..'] },
      proxy: {
        '/api': {
          target: env.VITE_BACKEND_URL ?? 'http://localhost:8000',
          changeOrigin: true,
        },
      },
    },
  };
});
