# Portfolio de Rayane LALI

Site de [Rayane LALI](https://rayane2l.github.io/portfolio/), étudiant en cybersécurité à Epitech Nice.

Site sobre sur fond noir : texte gris clair, un seul bleu pour les liens et les stacks, sans effet lumineux ni animation.

## Stack

- React 19 + TypeScript, Tailwind CSS 4, construit avec Vite
- Pages pré-rendues à la construction : le contenu se lit sans JavaScript et reste indexable

## Pages

| Fichier | Contenu |
|---|---|
| `index.html` | Accueil : présentation, recherche, aperçu des projets, du parcours et des contacts |
| `projets.html` | Projets par domaine (cybersécurité, IA et data, développement, électronique et produit), puis modules d'apprentissage |
| `parcours.html` | Formation, expériences, compétences, langues |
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

## Structure

```
blender/atheris.py      ancien modèle 3D de l'Atheris (script Blender), plus utilisé par le site
public/                 polices, favicon
scripts/prerender.mjs   pré-rendu des pages
src/data/content.ts     tout le texte du site
src/pages.tsx           les quatre pages
src/components/         mise en page et blocs réutilisables
```

## Déploiement

Chaque push sur `main` lance `.github/workflows/deploy.yml` : vérification des types, construction, publication sur GitHub Pages.

## Sécurité

- Content-Security-Policy stricte en production : `default-src 'none'`, scripts, styles, images et polices en `'self'`, aucune requête réseau depuis la page (`connect-src 'none'`).
- Aucune requête tierce : polices hébergées avec le site, pas de CDN ni de traceur.

## Polices

JetBrains Mono et IBM Plex Sans, sous licence SIL Open Font License 1.1.
