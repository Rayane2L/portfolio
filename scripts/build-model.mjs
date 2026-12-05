// Reconstruit le massif de l'accueil avec Blender : modèle 3D, image de fond, aperçus.
// Usage : npm run model   (variable BLENDER pour un autre chemin de Blender)
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
if (!existsSync(blender)) {
  console.error(`Blender introuvable : ${blender} (définir la variable BLENDER)`);
  process.exit(1);
}
execFileSync(blender, ['--background', '--factory-startup', '--python', resolve(root, 'blender/massif.py'), '--', resolve(root, 'public/models'), resolve(root, 'blender/previews')], { stdio: 'inherit' });
