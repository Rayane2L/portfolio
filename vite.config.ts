import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const pages = ['index', 'projets', 'parcours', 'competences', 'contact'];

// CSP stricte en production uniquement : le serveur de dev de Vite injecte des scripts en ligne.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'", // chargement du modèle 3D du massif
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function cspInProduction(): Plugin {
  return {
    name: 'csp-in-production',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
  };
}

// Aperçus de lien (LinkedIn, Discord, etc.) : les robots exigent des URL absolues.
// L'image est servie par le site lui-même, ce qui respecte img-src 'self'.
const SITE = 'https://rayane2l.github.io/portfolio/';
const APERCU = {
  url: `${SITE}assets/apercu.jpg`,
  alt: "Rayane LALI, étudiant en cybersécurité à Epitech Nice : un alpiniste face à un massif enneigé, rendu 3D low poly.",
};

// Titre et description sont repris de chaque page : une seule source à tenir à jour.
function openGraph(): Plugin {
  return {
    name: 'open-graph',
    transformIndexHtml(html, ctx) {
      const page = ctx.filename.replace(/\\/g, '/').split('/').pop()!.replace(/\.html$/, '');
      const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
      const description = html.match(/<meta name="description" content="([^"]*)">/)?.[1];
      if (!title || !description) throw new Error(`titre ou description absent dans ${page}.html`);
      const url = page === 'index' ? SITE : `${SITE}${page}.html`;
      const meta = (attr: 'property' | 'name', key: string, content: string) =>
        ({ tag: 'meta', attrs: { [attr]: key, content }, injectTo: 'head' }) as const;
      return [
        { tag: 'link', attrs: { rel: 'canonical', href: url }, injectTo: 'head' },
        meta('property', 'og:type', 'website'),
        meta('property', 'og:site_name', 'Rayane LALI'),
        meta('property', 'og:locale', 'fr_FR'),
        meta('property', 'og:title', title),
        meta('property', 'og:description', description),
        meta('property', 'og:url', url),
        meta('property', 'og:image', APERCU.url),
        meta('property', 'og:image:type', 'image/jpeg'),
        meta('property', 'og:image:width', '1200'),
        meta('property', 'og:image:height', '630'),
        meta('property', 'og:image:alt', APERCU.alt),
        meta('name', 'twitter:card', 'summary_large_image'),
        meta('name', 'twitter:title', title),
        meta('name', 'twitter:description', description),
        meta('name', 'twitter:image', APERCU.url),
        meta('name', 'twitter:image:alt', APERCU.alt),
      ];
    },
  };
}

// Le modèle 3D et l'image de fond gardent le même nom d'une version à l'autre, et GitHub Pages les
// laisse en cache 10 minutes : une empreinte de leur contenu, ajoutée à l'URL, fait reprendre les
// nouveaux dès le déploiement. Préchargement (index.html) et chargement (Home.tsx) partagent l'URL.
const fingerprint = (path: string) =>
  createHash('sha256').update(readFileSync(resolve(import.meta.dirname, 'public', path))).digest('hex').slice(0, 10);
const MASSIF = {
  glb: `./models/massif.glb?v=${fingerprint('models/massif.glb')}`,
  webp: `./assets/massif.webp?v=${fingerprint('assets/massif.webp')}`,
};

function versionedMassif(): Plugin {
  return {
    name: 'massif-versionne',
    transformIndexHtml: (html) =>
      html.replace('href="./models/massif.glb"', `href="${MASSIF.glb}"`).replace('href="./assets/massif.webp"', `href="${MASSIF.webp}"`),
  };
}

export default defineConfig({
  // chemins relatifs : le site est servi sous /portfolio/ sur GitHub Pages
  base: './',
  plugins: [react(), tailwindcss(), cspInProduction(), openGraph(), versionedMassif()],
  define: {
    __MASSIF_GLB__: JSON.stringify(MASSIF.glb),
    __MASSIF_WEBP__: JSON.stringify(MASSIF.webp),
  },
  build: {
    assetsDir: 'bundle',
    rollupOptions: {
      input: Object.fromEntries(pages.map((p) => [p, resolve(import.meta.dirname, `${p}.html`)])),
    },
  },
  preview: { port: 4173 },
  server: { port: 5173 },
});
