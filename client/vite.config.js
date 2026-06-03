import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    // PWAの基盤。`autoUpdate` はサービスワーカーを常に最新に保つ。下のマニフェストは
    // 後でインストール可能化／オフライン対応を進めるための出発点。
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'RSS Reader',
        short_name: 'RSS',
        description: 'Self-hosted simple RSS reader',
        theme_color: '#1f2933',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    // すべてのインターフェースで待ち受け、Dockerコンテナの外からも開発サーバーに
    // アクセスできるようにする。
    host: true,
    // 開発中はUIがポート3000のExpress APIと通信する。
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
