// Brume : nappes superposées qui dérivent dans les creux (brume en volume, à peu de frais) et bancs
// de nuages accrochés aux flancs. La profondeur du relief, rendue juste avant, sert à fondre la brume
// contre la montagne : aucune arête dure là où une nappe ou un nuage touche la pente.
// La lune l'éclaire en bleu pâle, la nuit l'absorbe au loin, le feu de camp la teinte autour de lui.

import { CanvasTexture, Color, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type Texture } from 'three';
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

// profondeur de la scène (relief seul) et fondu contre elle
const SOFT = /* glsl */ `
  #include <packing>
  uniform sampler2D uDepth;
  uniform vec2 uResolution;
  uniform float uNear;
  uniform float uFar;
  float sceneDistance() {
    float d = texture2D(uDepth, gl_FragCoord.xy / uResolution).x;
    return -perspectiveDepthToViewZ(d, uNear, uFar);
  }
`;

// couleur de la brume : lune, nuit au loin, lueur du feu
const LIGHT = /* glsl */ `
  uniform vec3 uMist;
  uniform vec3 uFog;
  uniform vec3 uFirePos;
  uniform vec3 uFire;
  vec3 mistColor(vec3 world, float depth) {
    vec3 c = mix(uMist, uFog, smoothstep(12.0, 70.0, depth) * 0.75);
    float df = distance(world, uFirePos);
    return c + uFire * 0.5 * exp(-df * df * 0.3);
  }
`;

export interface Shared {
  uDepth: { value: Texture | null };
  uResolution: { value: Vector2 };
  uNear: { value: number };
  uFar: { value: number };
  uTime: { value: number };
  uMist: { value: Color };
  uFog: { value: Color };
  uFirePos: { value: Vector3 };
  uFire: { value: Color };
}

/** Texture de nuage : bruit fractal découpé dans une ellipse à base plate (pas d'image externe). */
function cloudTexture(seed: number): CanvasTexture {
  const rnd = seeded(seed);
  const perm = Array.from({ length: 256 }, () => rnd());
  const h = (x: number, y: number) => perm[(((x * 73856093) ^ (y * 19349663)) >>> 0) & 255];
  const vn = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const W = 200, H = 100;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = x / W, ny = y / H;
      const f = 0.5 * vn(nx * 5, ny * 2.6) + 0.3 * vn(nx * 10.3 + 7, ny * 5.1) + 0.2 * vn(nx * 21 + 3, ny * 10.4);
      // ellipse plus nette en bas : les nuages ont une base plate
      const dx = (nx - 0.5) * 2, dy = (ny - 0.56) * (ny > 0.56 ? 3.2 : 1.7);
      const mask = 1 - Math.min(1, Math.max(0, (Math.hypot(dx, dy) - 0.45) / 0.55));
      const a = Math.min(1, Math.max(0, (f - 0.32) * 2.4)) * mask * mask;
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return new CanvasTexture(c);
}

interface Cloud {
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  /** Dérive horizontale (unités/s) ; les nuages qui sortent du massif reviennent de l'autre côté. */
  speed: number;
  /** Nuages autour de l'alpiniste : ils vont et viennent autour de lui au lieu de dériver. */
  orbit?: { cx: number; amp: number; rate: number };
  y0: number;
  phase: number;
}

export function createBrume(shared: Shared, climberAt: Vector3) {
  const group = new Group();
  const rnd = seeded(5);

  // ---------- nappes : tranches horizontales, plus denses en bas ----------
  const LAYERS = 9;
  const sheet = new PlaneGeometry(76, 58);
  for (let i = 0; i < LAYERS; i++) {
    const k = i / (LAYERS - 1);
    const mesh = new Mesh(
      sheet,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...shared, uLayer: { value: k }, uOpacity: { value: 0.19 - 0.1 * k } },
        vertexShader: /* glsl */ `
          varying vec3 vWorld;
          varying vec2 vUv;
          varying float vDepth;
          void main() {
            vUv = uv;
            vec4 w = modelMatrix * vec4(position, 1.0);
            vWorld = w.xyz;
            vec4 mv = viewMatrix * w;
            vDepth = -mv.z;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uLayer;
          uniform float uOpacity;
          varying vec3 vWorld;
          varying vec2 vUv;
          varying float vDepth;
          ${NOISE}
          ${SOFT}
          ${LIGHT}
          void main() {
            // bruit déformé qui dérive : volutes plutôt que taches
            vec2 p = vWorld.xz * 0.13 + uLayer * 4.7;
            vec2 drift = vec2(uTime * 0.016, uTime * 0.005) * (1.0 + uLayer * 0.7);
            vec2 q = vec2(fbm(p * 0.8 - drift), fbm(p * 0.8 + 3.3 + drift * 0.6));
            float n = fbm(p + drift + q * 1.4);
            float dens = smoothstep(0.38 + uLayer * 0.16, 0.8, n);
            float edge = smoothstep(0.0, 0.14, 0.5 - max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
            float soft = smoothstep(0.0, 1.3, sceneDistance() - vDepth);
            float near = smoothstep(1.5, 7.0, vDepth);
            gl_FragColor = vec4(mistColor(vWorld, vDepth), dens * uOpacity * edge * soft * near);
          }
        `,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0.25 + k * 2.6, 7);
    mesh.renderOrder = 1;
    group.add(mesh);
  }

  // ---------- bancs de nuages : panneaux tournés vers la caméra, fondus contre le relief ----------
  const textures = [cloudTexture(11), cloudTexture(23), cloudTexture(37), cloudTexture(53)];
  const quad = new PlaneGeometry(1, 1);
  const clouds: Cloud[] = [];
  // soft : distance de fondu contre le relief. Les grands bancs s'y effacent en douceur ; les voiles
  // proches de l'alpiniste gardent un fondu court, sinon le rocher juste derrière y creuserait un trou.
  function add(w: number, h: number, pos: Vector3, opacity: number, speed: number, orbit?: Cloud['orbit'], soft = 1.8) {
    const mesh = new Mesh(
      quad,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          ...shared,
          uMap: { value: textures[clouds.length % 4] },
          uOpacity: { value: opacity },
          uScale: { value: new Vector2(w, h) },
          uSoft: { value: soft },
        },
        vertexShader: /* glsl */ `
          uniform vec2 uScale;
          varying vec2 vUv;
          varying vec3 vWorld;
          varying float vDepth;
          void main() {
            vUv = uv;
            vWorld = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            mv.xy += position.xy * uScale;
            vDepth = -mv.z;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          uniform float uOpacity;
          uniform float uSoft;
          varying vec2 vUv;
          varying vec3 vWorld;
          varying float vDepth;
          ${SOFT}
          ${LIGHT}
          void main() {
            float a = texture2D(uMap, vUv).a;
            float soft = smoothstep(0.0, uSoft, sceneDistance() - vDepth);
            float near = smoothstep(1.0, 5.0, vDepth);
            // le haut du nuage, tourné vers la lune, est un peu plus clair
            vec3 c = mistColor(vWorld, vDepth) * (0.85 + 0.3 * vUv.y);
            gl_FragColor = vec4(c, a * uOpacity * soft * near);
          }
        `,
      }),
    );
    mesh.position.copy(pos);
    mesh.frustumCulled = false; // le panneau est agrandi dans le shader
    mesh.renderOrder = 2;
    group.add(mesh);
    clouds.push({ mesh, speed, orbit, y0: pos.y, phase: rnd() * Math.PI * 2 });
  }
  const dir = () => (rnd() < 0.5 ? -1 : 1);

  // bancs à mi-hauteur, entre les sommets
  for (let i = 0; i < 16; i++) {
    const w = 7 + rnd() * 7;
    add(w, w * 0.42, new Vector3(-16 + rnd() * 32, 2.4 + rnd() * 2.6, -9 + rnd() * 11), 0.3 + rnd() * 0.25, (0.1 + rnd() * 0.16) * dir());
  }
  // nappes basses au pied des montagnes et au premier plan
  for (let i = 0; i < 10; i++) {
    const w = 6 + rnd() * 6;
    add(w, w * 0.3, new Vector3(-16 + rnd() * 32, 1.0 + rnd() * 1.4, 0 + rnd() * 7), 0.26 + rnd() * 0.2, (0.14 + rnd() * 0.18) * dir());
  }
  // voiles qui passent autour de l'alpiniste, devant et derrière lui
  for (let i = 0; i < 6; i++) {
    const w = 2.6 + rnd() * 2.4;
    const pos = new Vector3(climberAt.x - 1.5 + rnd() * 3, climberAt.y - 1.0 + rnd() * 1.8, climberAt.z - 0.8 + rnd() * 2.4);
    add(w, w * 0.36, pos, 0.24 + rnd() * 0.12, 0, { cx: pos.x, amp: 1.4 + rnd() * 1.4, rate: (0.14 + rnd() * 0.12) * dir() }, 0.3);
  }

  function update(now: number, dt: number) {
    for (const c of clouds) {
      const p = c.mesh.position;
      if (c.orbit) p.x = c.orbit.cx + Math.sin((now / 1000) * c.orbit.rate + c.phase) * c.orbit.amp;
      else {
        p.x += c.speed * dt;
        if (p.x > 18) p.x = -18;
        if (p.x < -18) p.x = 18;
      }
      p.y = c.y0 + Math.sin(now / 5200 + c.phase) * 0.12; // léger flottement
    }
  }

  return { group, update };
}
