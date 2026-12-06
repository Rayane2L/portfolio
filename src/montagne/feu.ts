// Feu de camp à côté de l'alpiniste (bûches et pierres modélisées dans Blender, repère « feu-flamme ») :
// flammes sur deux panneaux tournés vers la caméra et déformées par un bruit qui monte, braises qui
// s'envolent, halo, fumée légère. Sa lumière vacillante (uFirePos, uFire) éclaire la neige,
// l'alpiniste, les bûches et la brume : leurs shaders partagent ces uniformes.

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
} from 'three';
import { seeded } from './ciel';

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { return 0.5 * vnoise(p) + 0.3 * vnoise(p * 2.03 + 3.7) + 0.2 * vnoise(p * 4.1 - 1.3); }
`;

/** Teinte de la lumière du feu (multipliée par l'intensité vacillante). */
const FIRE_TINT = new Color(1.0, 0.48, 0.16);

function flame(size: Vector2, seed: number, hot: number): Mesh {
  const geometry = new PlaneGeometry(1, 1);
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uSize: { value: size }, uSeed: { value: seed }, uHot: { value: hot } },
      vertexShader: /* glsl */ `
        uniform vec2 uSize;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          // panneau qui pivote autour de la verticale pour toujours faire face à la caméra
          vec3 center = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec3 toCam = cameraPosition - center;
          toCam.y = 0.0;
          vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), normalize(toCam)));
          vec3 world = center + right * (uv.x - 0.5) * uSize.x + vec3(0.0, uv.y * uSize.y, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uSeed;
        uniform float uHot;
        varying vec2 vUv;
        ${NOISE}
        void main() {
          vec2 p = vec2(vUv.x - 0.5, vUv.y);
          // la flamme ondule : la déformation monte avec elle
          p.x += (vnoise(vec2(p.y * 3.2 - uTime * 2.4, uSeed)) - 0.5) * 0.32 * p.y;
          float width = 0.4 * pow(1.0 - p.y, 0.85) * smoothstep(-0.05, 0.16, p.y);
          float body = 1.0 - smoothstep(width * 0.45, width, abs(p.x));
          float lick = fbm(vec2(p.x * 5.5 + uSeed, p.y * 3.4 - uTime * 3.6));
          float f = body * smoothstep(0.2, 0.7, lick + (1.0 - p.y) * 0.62 - 0.3);
          // cœur presque blanc, orange, bords rouges
          vec3 c = mix(vec3(0.85, 0.16, 0.02), vec3(1.0, 0.52, 0.1), smoothstep(0.08, 0.45, f));
          c = mix(c, vec3(1.0, 0.9, 0.62), smoothstep(0.55, 0.95, f) * uHot);
          gl_FragColor = vec4(c, f * (1.0 - smoothstep(0.7, 1.0, p.y)));
        }
      `,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

function embers(pixelRatio: number): Points {
  const rnd = seeded(41);
  const n = 46;
  const pos = new Float32Array(n * 3);
  const seed = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos.set([(rnd() - 0.5) * 0.3, 0.1 + rnd() * 0.15, (rnd() - 0.5) * 0.3], i * 3);
    seed.set([rnd(), 0.22 + rnd() * 0.3, rnd()], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new BufferAttribute(seed, 3));
  const points = new Points(
    g,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: pixelRatio } },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute vec3 aSeed;
        varying float vLife;
        void main() {
          // chaque braise monte, tourbillonne et s'éteint, puis repart du foyer
          float life = fract(uTime * aSeed.y + aSeed.x);
          float a = aSeed.z * 6.2832;
          vec3 p = position;
          p.y += life * (1.4 + aSeed.z * 1.2);
          p.x += (sin(uTime * 1.9 + a * 3.0) * 0.14 + cos(a) * 0.3) * life;
          p.z += (cos(uTime * 1.4 + a * 2.0) * 0.14 + sin(a) * 0.3) * life;
          vLife = life;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uPixelRatio * clamp(34.0 / -mv.z, 1.2, 4.0) * (1.0 - life * 0.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vLife;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float a = exp(-dot(q, q) * 12.0) * (1.0 - vLife) * smoothstep(0.0, 0.06, vLife);
          gl_FragColor = vec4(mix(vec3(1.0, 0.78, 0.35), vec3(0.95, 0.22, 0.04), vLife), a);
        }
      `,
    }),
  );
  points.frustumCulled = false;
  return points;
}

/** Dégradé radial dessiné dans un canvas (halo du feu, bouffées de fumée). */
function radial(stops: [number, string][]): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

interface Puff {
  sprite: Sprite;
  phase: number;
}

export interface FireLight {
  /** Centre des flammes (repère du monde). */
  pos: Vector3;
  /** Couleur × intensité, mise à jour à chaque image. */
  color: Color;
}

export function createFeu(base: Vector3, light: FireLight, pixelRatio: number) {
  const group = new Group();
  group.position.copy(base);
  light.pos.copy(base).add(new Vector3(0, 0.3, 0));

  const outer = flame(new Vector2(0.72, 1.25), 1.7, 0.4);
  const inner = flame(new Vector2(0.42, 0.78), 7.3, 1.0);
  inner.position.set(0.02, 0, 0.02);
  const sparks = embers(pixelRatio);

  const haloTex = radial([
    [0, 'rgba(255,190,110,0.85)'],
    [0.25, 'rgba(255,130,50,0.32)'],
    [0.6, 'rgba(255,90,30,0.07)'],
    [1, 'rgba(255,80,20,0)'],
  ]);
  const halo = new Sprite(new SpriteMaterial({ map: haloTex, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
  halo.scale.setScalar(2.2);
  halo.position.y = 0.35;
  const glow = new Sprite(new SpriteMaterial({ map: haloTex, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.22 }));
  glow.scale.setScalar(6.5);
  glow.position.y = 0.5;

  // fumée : quelques bouffées grises qui montent, s'élargissent et se dissipent
  const smokeTex = radial([
    [0, 'rgba(255,255,255,0.55)'],
    [0.5, 'rgba(255,255,255,0.18)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  const puffs: Puff[] = [];
  for (let i = 0; i < 7; i++) {
    const sprite = new Sprite(new SpriteMaterial({ map: smokeTex, color: new Color('#8d95a6'), transparent: true, depthWrite: false, opacity: 0 }));
    group.add(sprite);
    puffs.push({ sprite, phase: i / 7 });
  }

  group.add(glow, halo, outer, inner, sparks);
  const flames = [outer.material, inner.material, sparks.material] as ShaderMaterial[];

  function update(now: number) {
    const t = now / 1000;
    for (const m of flames) m.uniforms.uTime.value = t;
    // vacillement : plusieurs fréquences, jamais de coupure franche
    const flick = 1 + 0.16 * Math.sin(t * 11.3) + 0.1 * Math.sin(t * 17.9 + 1.3) + 0.08 * Math.sin(t * 5.1 + 0.4) + 0.05 * Math.sin(t * 31.7);
    light.color.copy(FIRE_TINT).multiplyScalar(1.15 * flick);
    halo.material.opacity = 0.4 + 0.12 * flick;
    halo.scale.setScalar(2.0 + 0.25 * flick);
    glow.material.opacity = 0.16 + 0.06 * flick;
    for (const p of puffs) {
      const life = (t / 7 + p.phase) % 1;
      p.sprite.position.set(Math.sin(t * 0.4 + p.phase * 9) * 0.15 + life * 0.9, 0.9 + life * 2.8, -life * 0.35);
      p.sprite.scale.setScalar(0.5 + life * 1.9);
      p.sprite.material.opacity = 0.22 * Math.sin(Math.PI * Math.min(1, life * 1.15));
      // éclairée par le feu en bas, par la lune en haut
      p.sprite.material.color.setRGB(0.55 + 0.25 * (1 - life), 0.55 + 0.05 * life, 0.6 + 0.1 * life);
    }
  }

  return { group, update };
}
