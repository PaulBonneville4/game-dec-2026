/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Palette Game Boy Color « printemps » (cf. scripts/make-icons.mjs et index.html).
const CREAM = '#f3efcf';
const TENDER_GREEN = '#9bc46a';

// GitHub Pages sert le jeu sous /game-dec-2026/. BASE_PATH permet de le surcharger.
export default defineConfig(({ command }) => ({
    base: process.env.BASE_PATH ?? (command === 'build' ? '/game-dec-2026/' : '/'),
    plugins: [
        react(),
        VitePWA({
            registerType: 'autoUpdate',
            injectRegister: 'auto',
            // Service worker désactivé en dev.
            devOptions: { enabled: false },
            includeAssets: ['favicon.png', 'apple-touch-icon.png'],
            manifest: {
                name: 'Ant Empire Simulator',
                short_name: 'Ant Empire',
                description: 'Fonde un empire fourmilier : idle tycoon rétro.',
                lang: 'fr',
                display: 'standalone',
                orientation: 'portrait',
                background_color: CREAM,
                theme_color: TENDER_GREEN,
                // Relatifs à l'URL du manifest, donc valables sous /game-dec-2026/.
                start_url: '.',
                scope: '.',
                icons: [
                    { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
                    { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
                    { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
                ],
            },
            workbox: {
                globPatterns: ['**/*.{js,css,html,png,svg,woff2,webmanifest}'],
                // Le chunk Phaser pèse ~1,6 Mo.
                maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
                // Relatif : workbox le résout par rapport au scope du SW (le base).
                navigateFallback: 'index.html',
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                skipWaiting: true,
            },
        }),
    ],
    logLevel: 'warn',
    build: {
        chunkSizeWarningLimit: 2000,
        rolldownOptions: {
            output: {
                // Phaser dans son propre chunk : il change rarement, le cache reste valide.
                codeSplitting: {
                    groups: [{ name: 'phaser', test: /[\\/]node_modules[\\/]phaser[\\/]/ }],
                },
            },
        },
    },
    test: {
        environment: 'node',
        include: ['src/**/*.test.ts'],
    },
}));
