# Portfolio de Rayane LALI

Site de [Rayane LALI](https://rayane2l.github.io/portfolio/), étudiant en cybersécurité à Epitech Nice.

L'accueil est un massif enneigé au clair de lune, modélisé dans Blender et affiché en 3D : chaque montagne mène à une page (Parcours, Projets, Compétences) et un alpiniste en tenue noire et short baggy, piolet en main, qui regarde les sommets, mène au contact. Choisir une montagne y fait monter la caméra dans les nuages avant d'ouvrir la page, qui apparaît quand ils se dissipent ; de la brume dérive en permanence autour des sommets, au pied des montagnes et autour de l'alpiniste ; la neige descend jusqu'au pied du massif. Le relief est taillé en facettes mais construit comme un vrai massif : sommets pyramidaux à arêtes reliés par des cols, éperons, érosion simulée (couloirs, éboulis), neige qui tient sur les replats et dans les couloirs, roche à nu sur les faces raides, chaîne lointaine dans la brume. La brume monte en nappes qui dérivent dans les creux et se fondent contre la pente ; le ciel est piqué d'étoiles qui scintillent le long de la voie lactée, traversé de temps en temps par une étoile filante ; un feu de camp crépite à côté de l'alpiniste, ses braises s'envolent et sa lueur réchauffe la neige, l'alpiniste et la brume. Sans animation (préférence « réduire les animations »), tout reste figé. Les pages intérieures restent sobres, sur fond noir.

## Stack

- React 19 + TypeScript, Tailwind CSS 4, construit avec Vite
- Pages pré-rendues à la construction : le contenu se lit sans JavaScript et reste indexable
- three.js pour le massif, chargé seulement sur l'accueil ; sans WebGL, l'image rendue par Blender reste en fond et les rubriques s'affichent en liste
- Blender 5.3 (script Python, numpy) pour le relief, son érosion et l'alpiniste, 330 Ko

## Pages

| Fichier | Contenu |
|---|---|
| `index.html` | Accueil : le massif, avec nom, spécialités et recherche |
| `projets.html` | Projets par domaine (cybersécurité, IA et data, développement, électronique et produit), puis modules d'apprentissage |
| `parcours.html` | Présentation, formation, expériences, langues, recherche |
| `competences.html` | Compétences par domaine |
| `contact.html` | GitHub, LinkedIn, e-mail |

## Commandes

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

```bash
npm run preview
```

`npm run model` reconstruit le massif : Blender génère `public/models/massif.glb`, l'image de fond `public/assets/massif.webp` et des aperçus dans `blender/previews/`. Le chemin de Blender se change avec la variable `BLENDER`. Le modèle et l'image de fond sont appelés avec une empreinte de leur contenu (`massif.glb?v=…`, calculée par `vite.config.ts`) : les visiteurs reçoivent la nouvelle version dès le déploiement, sans attendre la fin du cache.

## Structure

```
blender/massif.py       massif, sommets et alpiniste (script Blender) ; massif.blend à ouvrir dans Blender
blender/atheris.py      ancien modèle 3D de l'Atheris, plus utilisé par le site
public/                 polices, favicon, image de fond, modèle 3D
scripts/prerender.mjs   pré-rendu des pages
src/data/content.ts     tout le texte du site
src/pages.tsx           les pages intérieures
src/components/Home.tsx l'accueil : massif, fanions, ascension vers les pages
src/montagne/massif3d.ts rendu 3D : neige, lune, lumière du feu, couleurs de la tenue de l'alpiniste, caméra
src/montagne/ciel.ts    étoiles scintillantes, voie lactée, étoiles filantes
src/montagne/brume.ts   nappes de brume et bancs de nuages, fondus contre le relief
src/montagne/feu.ts     flammes, braises, halo et fumée du feu de camp
src/components/         mise en page et blocs réutilisables
```

## Déploiement

Chaque push sur `main` lance `.github/workflows/deploy.yml` : vérification des types, construction, publication sur GitHub Pages.

## Sécurité

- Content-Security-Policy stricte en production : `default-src 'none'`, scripts, styles, images et polices en `'self'`, requêtes réseau limitées au site (`connect-src 'self'`, pour le modèle 3D).
- Aucune requête tierce : polices hébergées avec le site, pas de CDN ni de traceur.

## Polices

JetBrains Mono et IBM Plex Sans, sous licence SIL Open Font License 1.1.
