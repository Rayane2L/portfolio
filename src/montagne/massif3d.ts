// Massif enneigé au clair de lune (modèle : blender/massif.py).
// Le glb contient le relief érodé, la chaîne lointaine, l'alpiniste et un nœud vide par sommet.
// Blender précalcule par sommet la neige, l'occlusion ambiante et l'écoulement (attribut couleur) ;
// la lumière de lune, le grain et le scintillement de la neige, les strates de la roche,
// le contre-jour de l'alpiniste et la brume sont calculés ici.
// Repères : « sommet-<page> » pour chaque montagne, « alpiniste-tete » pour Contact.

import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface FlagPosition {
  x: number;
  y: number;
  visible: boolean;
}

export interface MassifOptions {
  url: string;
  /** Appelé à chaque image avec la position à l'écran (px) du sommet de chaque pic. */
  onFrame: (positions: Record<string, FlagPosition>) => void;
}

export interface Massif {
  /** Vole vers un repère (ou la vue d'ensemble) ; la promesse se résout à l'arrivée. */
  focus: (id: string | null) => Promise<void>;
  /** Place la caméra sur un repère sans animation (retour d'une page). */
  jump: (id: string) => void;
  destroy: () => void;
}

const SKY_TOP = new Color('#04060c');
const SKY_HORIZON = new Color('#18233a');
const FOG = new Color('#0e1626');
const MOON_DIR = new Vector3(-0.55, 0.62, 0.56).normalize();

// vue d'ensemble : cadrée pour que tous les sommets tiennent dans la largeur (voir fitOverview)
const MASSIF_X = [-10.6, 9.4];
const OVERVIEW = { eye: new Vector3(0, 6.2, 19.5), target: new Vector3(0, 2.6, -3) };

const terrainMaterial = () =>
  new ShaderMaterial({
    uniforms: {
      uMoon: { value: MOON_DIR },
      uFog: { value: FOG },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 bake;
      varying vec3 vWorld;
      varying vec3 vBake;
      varying float vDepth;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vBake = bake.rgb;
        vec4 mv = viewMatrix * w;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uMoon;
      uniform vec3 uFog;
      uniform float uTime;
      varying vec3 vWorld;
      varying vec3 vBake;
      varying float vDepth;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) { return 0.55 * vnoise(p) + 0.3 * vnoise(p * 2.1 + 3.7) + 0.15 * vnoise(p * 4.3 - 1.3); }

      void main() {
        // normale de facette : rendu taillé, sans normales dans le fichier
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        if (n.y < 0.0) n = -n;
        vec3 v = normalize(cameraPosition - vWorld);

        // précalculs de Blender : neige (pente lissée, couloirs, altitude), occlusion, écoulement
        float ao = vBake.g;
        float flow = vBake.b;
        float grain = fbm(vWorld.xz * 1.4 + vWorld.y * 0.3);

        // la pente de la facette décide (limite nette, rendu taillé) ; les précalculs déplacent
        // le seuil : la neige remplit les couloirs, les arêtes ventées restent rocheuses
        float s = n.y + 0.34 * (vBake.r - 0.5) + (grain - 0.5) * 0.12;
        float snow = smoothstep(0.5, 0.55, s);
        // plaques de neige collées aux faces raides près des sommets
        float plaque = smoothstep(0.24, 0.3, n.y) * smoothstep(3.2, 6.2, vWorld.y) * smoothstep(0.62, 0.66, vnoise(vWorld.xz * 2.3 + vWorld.y * 1.7));
        snow = max(snow, plaque * 0.75);

        // roche : strates horizontales, traînées sombres dans les ravines
        float strata = vnoise(vec2(vWorld.y * 5.5 + 2.0 * vnoise(vWorld.xz * 0.7), 0.5));
        vec3 rock = mix(vec3(0.07, 0.08, 0.11), vec3(0.14, 0.15, 0.19), strata) * (0.8 + 0.4 * grain);
        rock *= 1.0 - 0.35 * smoothstep(0.35, 0.7, flow);
        vec3 ice = mix(vec3(0.68, 0.76, 0.92), vec3(0.8, 0.86, 0.98), grain);
        vec3 base = mix(rock, ice, snow);

        // lune : diffuse, enveloppée sur la neige (lumière qui diffuse dans le manteau)
        float ndl = dot(n, uMoon);
        float diff = mix(max(ndl, 0.0), max((ndl + 0.3) / 1.3, 0.0), snow * 0.6);
        // ciel : lumière d'en haut, bouchée dans les creux
        vec3 sky = vec3(0.16, 0.2, 0.3) * (0.4 + 0.6 * ao) * (0.7 + 0.3 * n.y);
        vec3 color = base * (sky + diff * vec3(1.05, 1.1, 1.22) * (0.55 + 0.45 * ao));

        // scintillement des cristaux au premier plan, qui change avec le regard
        vec3 hv = normalize(uMoon + v);
        float sheen = pow(max(dot(n, hv), 0.0), 20.0);
        vec2 cell = floor(vWorld.xz * 48.0 + vWorld.y * 9.0);
        float glint = step(0.996, hash(cell + floor(v.xz * 40.0)));
        float near = 1.0 - smoothstep(8.0, 20.0, vDepth);
        color += snow * (sheen * 0.1 + glint * max(ndl, 0.0) * 0.3 * near) * vec3(0.86, 0.91, 1.0);

        // contre-jour : les arêtes vues de biais attrapent la lueur du ciel
        float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * smoothstep(0.15, 0.6, n.y);
        color += rim * vec3(0.05, 0.07, 0.12) * (0.5 + snow);

        // atmosphère : perspective aérienne au loin, nappes de brume qui dérivent dans les creux
        float aerial = 1.0 - exp(-vDepth * 0.024);
        float drift = vnoise(vWorld.xz * 0.3 + vec2(uTime * 0.03, uTime * 0.012));
        float mist = (1.0 - smoothstep(0.0, 1.7, vWorld.y + (drift - 0.5) * 1.1)) * 0.6;
        color = mix(color, uFog, clamp(max(aerial, mist), 0.0, 0.9));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });

// alpiniste : couleurs de sa tenue (attribut « tint », venu de Blender), lune et contre-jour
const climberMaterial = () =>
  new ShaderMaterial({
    uniforms: { uMoon: { value: MOON_DIR } },
    vertexShader: /* glsl */ `
      attribute vec3 tint;
      varying vec3 vWorld;
      varying vec3 vTint;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vTint = pow(tint, vec3(1.0 / 2.2)); // couleurs linéaires de Blender vers l'écran
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uMoon;
      varying vec3 vWorld;
      varying vec3 vTint;
      void main() {
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        vec3 v = normalize(cameraPosition - vWorld);
        if (dot(n, v) < 0.0) n = -n;
        float rim = pow(1.0 - max(dot(n, v), 0.0), 2.0);
        float moon = max(dot(n, uMoon), 0.0);
        vec3 color = vTint * (vec3(0.2, 0.23, 0.32) + moon * vec3(0.5, 0.55, 0.68)) + rim * vec3(0.14, 0.19, 0.3);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });

/** Couleurs par sommet de la tenue : COLOR_0 du glb, ramené à trois composantes. */
function tintFrom(mesh: Mesh) {
  const g = mesh.geometry;
  const c = g.getAttribute('color');
  const n = g.getAttribute('position').count;
  const tint = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    tint[i * 3] = c ? c.getX(i) : 0.1;
    tint[i * 3 + 1] = c ? c.getY(i) : 0.12;
    tint[i * 3 + 2] = c ? c.getZ(i) : 0.18;
  }
  g.setAttribute('tint', new BufferAttribute(tint, 3));
}

/** Précalculs du relief : COLOR_0 du glb (neige, occlusion, écoulement), valeurs neutres s'il manque. */
function bakeFrom(mesh: Mesh) {
  const g = mesh.geometry;
  const c = g.getAttribute('color');
  if (c) {
    g.setAttribute('bake', c);
    return;
  }
  const n = g.getAttribute('position').count;
  const bake = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) bake.set([0.85, 0.85, 0, 1], i * 4);
  g.setAttribute('bake', new BufferAttribute(bake, 4));
}

function sky(): Mesh {
  const mat = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { uTop: { value: SKY_TOP }, uHorizon: { value: SKY_HORIZON } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop; uniform vec3 uHorizon; varying vec3 vDir;
      void main() { gl_FragColor = vec4(mix(uHorizon, uTop, smoothstep(-0.02, 0.45, vDir.y)), 1.0); }
    `,
  });
  return new Mesh(new SphereGeometry(200, 32, 16), mat);
}

function stars(): Points {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const n = 700;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const az = rnd() * Math.PI * 2;
    const el = 0.04 + Math.pow(rnd(), 1.4) * 1.2;
    pos.set([Math.cos(el) * Math.sin(az) * 180, Math.sin(el) * 180, -Math.cos(el) * Math.cos(az) * 180], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  return new Points(g, new PointsMaterial({ color: '#cdd8ee', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false }));
}

function moon(): Group {
  const g = new Group();
  const disc = new Mesh(new SphereGeometry(2.3, 24, 12), new ShaderMaterial({
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'void main(){gl_FragColor=vec4(0.97,0.98,1.0,1.0);}',
  }));
  // halo : dégradé radial dessiné dans un canvas, additif
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(220,232,255,0.9)');
  grad.addColorStop(0.18, 'rgba(200,218,255,0.35)');
  grad.addColorStop(0.5, 'rgba(160,190,255,0.08)');
  grad.addColorStop(1, 'rgba(160,190,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const halo = new Sprite(new SpriteMaterial({ map: new CanvasTexture(c), blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  halo.scale.setScalar(26);
  g.add(halo, disc);
  // disque placé en haut à droite du ciel, derrière le massif (la lumière, elle, vient de face)
  g.position.set(0.42, 0.2, -0.88).normalize().multiplyScalar(150);
  return g;
}

/** Texture de nuage : amas de taches floues dessinées dans un canvas (pas d'image externe). */
function cloudTexture(seed: number): CanvasTexture {
  let x = seed;
  const rnd = () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 22; i++) {
    const cx = 40 + rnd() * 176, cy = 50 + rnd() * 40, r = 18 + rnd() * 34;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.32)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  return new CanvasTexture(c);
}

interface Cloud {
  sprite: Sprite;
  /** Dérive horizontale (unités/s) ; les nuages qui sortent du massif reviennent de l'autre côté. */
  speed: number;
  /** Nuages autour de l'alpiniste : ils vont et viennent autour de lui au lieu de dériver. */
  orbit?: { cx: number; amp: number; rate: number };
  y0: number;
  phase: number;
}

// position de l'alpiniste (repère three, voir blender/massif.py : OUTCROP)
const CLIMBER_AT = new Vector3(3.5, 2.8, 5.0);

/** Brume en mouvement : bancs hauts accrochés aux flancs, nappes basses, voiles autour de l'alpiniste. */
function clouds(): { group: Group; clouds: Cloud[] } {
  const group = new Group();
  const textures = [cloudTexture(11), cloudTexture(23), cloudTexture(37), cloudTexture(53)];
  const list: Cloud[] = [];
  let x = 5;
  const rnd = () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;

  function add(w: number, h: number, pos: Vector3, opacity: number, speed: number, orbit?: Cloud['orbit']) {
    const sprite = new Sprite(
      new SpriteMaterial({ map: textures[list.length % 4], color: new Color('#a9b9d6'), opacity, transparent: true, depthWrite: false, fog: false }),
    );
    sprite.scale.set(w, h, 1);
    sprite.position.copy(pos);
    group.add(sprite);
    list.push({ sprite, speed, orbit, y0: pos.y, phase: rnd() * Math.PI * 2 });
  }
  const dir = () => (rnd() < 0.5 ? -1 : 1);

  // bancs à mi-hauteur, entre les sommets
  for (let i = 0; i < 18; i++) {
    const w = 7 + rnd() * 7;
    add(w, w * 0.42, new Vector3(-16 + rnd() * 32, 2.2 + rnd() * 2.8, -9 + rnd() * 11), 0.16 + rnd() * 0.14, (0.1 + rnd() * 0.16) * dir());
  }
  // nappes basses au pied des montagnes et au premier plan
  for (let i = 0; i < 14; i++) {
    const w = 6 + rnd() * 6;
    add(w, w * 0.32, new Vector3(-16 + rnd() * 32, 0.9 + rnd() * 1.6, 0 + rnd() * 7), 0.14 + rnd() * 0.12, (0.14 + rnd() * 0.18) * dir());
  }
  // voiles qui passent autour de l'alpiniste
  for (let i = 0; i < 7; i++) {
    const w = 2.6 + rnd() * 2.4;
    // une partie passe devant lui, une partie derrière
    const pos = new Vector3(CLIMBER_AT.x - 1.5 + rnd() * 3, CLIMBER_AT.y - 1.0 + rnd() * 1.8, CLIMBER_AT.z - 0.8 + rnd() * 2.4);
    add(w, w * 0.36, pos, 0.24 + rnd() * 0.12, 0, { cx: pos.x, amp: 1.4 + rnd() * 1.4, rate: (0.14 + rnd() * 0.12) * dir() });
  }
  return { group, clouds: list };
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export async function createMassif(container: HTMLElement, { url, onFrame }: MassifOptions): Promise<Massif> {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setClearColor(SKY_HORIZON);
  const canvas = renderer.domElement;
  canvas.className = 'absolute inset-0 block h-full w-full';
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new Scene();
  const sea = clouds();
  scene.add(sky(), stars(), moon(), sea.group);

  const gltf = await new GLTFLoader().loadAsync(url);
  const summits: Record<string, Vector3> = {};
  const material = terrainMaterial();
  const climber = climberMaterial();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o: Object3D) => {
    if ((o as Mesh).isMesh) {
      // le nom peut être porté par le nœud parent du maillage
      let isClimber = false;
      for (let p: Object3D | null = o; p; p = p.parent) if (p.name === 'alpiniste') isClimber = true;
      if (isClimber) tintFrom(o as Mesh);
      else bakeFrom(o as Mesh);
      (o as Mesh).material = isClimber ? climber : material;
    }
    const m = /^sommet-(.+)$/.exec(o.name);
    if (m) summits[m[1]] = o.getWorldPosition(new Vector3());
    if (o.name === 'alpiniste-tete') summits.contact = o.getWorldPosition(new Vector3());
  });
  scene.add(gltf.scene);
  container.prepend(canvas);

  const camera = new PerspectiveCamera(36, 1, 0.1, 400);
  const eye = OVERVIEW.eye.clone();
  const target = OVERVIEW.target.clone();
  let from = { eye: eye.clone(), target: target.clone() };
  let to = { eye: eye.clone(), target: target.clone() };
  let t0 = -1;
  let arrive: (() => void) | null = null;
  const DURATION = reduceMotion ? 0 : 1500;

  function vantage(id: string) {
    const s = summits[id];
    if (id === 'contact') {
      // derrière lui, par-dessus son épaule : on regarde les sommets avec lui
      return { eye: new Vector3(s.x + 1.2, s.y + 0.2, s.z + 4.4), target: new Vector3(s.x - 0.4, s.y - 0.8, s.z - 1.5) };
    }
    // juste sous le sommet, comme au terme de l'ascension
    return { eye: new Vector3(s.x + 1.6, s.y + 0.3, s.z + 4.2), target: new Vector3(s.x, s.y - 0.3, s.z) };
  }

  function fitOverview() {
    // en portrait on rogne les crêtes extérieures pour garder les sommets et l'alpiniste assez grands
    const [x0, x1] = camera.aspect < 1 ? [-8.4, 7.4] : MASSIF_X;
    const cx = (x0 + x1) / 2;
    const half = (x1 - x0) / 2;
    const hfov = 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    const dist = Math.max(16, half / Math.tan(hfov / 2) + 3);
    // portrait : on regarde plus haut pour descendre le massif sous le titre
    const lift = camera.aspect < 1 ? 4.8 : 4.4;
    OVERVIEW.target.set(cx, lift, -2.5);
    OVERVIEW.eye.set(cx, 3.0 + dist * 0.12, -2.5 + dist);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 50 : 36;
    camera.updateProjectionMatrix();
    const atOverview = to.eye.equals(OVERVIEW.eye);
    fitOverview();
    if (atOverview) {
      to = { eye: OVERVIEW.eye.clone(), target: OVERVIEW.target.clone() };
      if (t0 < 0) {
        eye.copy(OVERVIEW.eye);
        target.copy(OVERVIEW.target);
      }
    }
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  let visible = true;
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(container);

  const tmp = new Vector3();
  let raf = 0;
  let last = performance.now();
  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    raf = requestAnimationFrame(frame);
    if (!visible) return;
    if (t0 >= 0) {
      const k = DURATION ? Math.min(1, (now - t0) / DURATION) : 1;
      const e = ease(k);
      eye.lerpVectors(from.eye, to.eye, e);
      eye.y += Math.sin(Math.PI * e) * 0.8; // trajectoire en arc : on s'élève vers le sommet
      target.lerpVectors(from.target, to.target, e);
      if (k === 1) {
        t0 = -1;
        arrive?.();
        arrive = null;
      }
    }
    // très léger balancement, comme une respiration de la caméra
    if (!reduceMotion) {
      material.uniforms.uTime.value = now / 1000; // la brume des creux dérive lentement
      for (const c of sea.clouds) {
        const p = c.sprite.position;
        if (c.orbit) p.x = c.orbit.cx + Math.sin((now / 1000) * c.orbit.rate + c.phase) * c.orbit.amp;
        else {
          p.x += c.speed * dt;
          if (p.x > 18) p.x = -18;
          if (p.x < -18) p.x = 18;
        }
        p.y = c.y0 + Math.sin(now / 5200 + c.phase) * 0.12; // léger flottement
      }
    }
    const sway = reduceMotion ? 0 : Math.sin(now / 4200) * 0.18;
    camera.position.set(eye.x + sway, eye.y + sway * 0.3, eye.z);
    camera.lookAt(target);
    renderer.render(scene, camera);

    const w = container.clientWidth, h = container.clientHeight;
    const out: Record<string, FlagPosition> = {};
    for (const [id, s] of Object.entries(summits)) {
      tmp.copy(s).project(camera);
      out[id] = { x: (tmp.x * 0.5 + 0.5) * w, y: (-tmp.y * 0.5 + 0.5) * h, visible: tmp.z < 1 && Math.abs(tmp.x) < 1.05 && tmp.y < 1.1 };
    }
    onFrame(out);
  }
  raf = requestAnimationFrame(frame);

  return {
    focus(id) {
      from = { eye: eye.clone(), target: target.clone() };
      to = id && summits[id] ? vantage(id) : { eye: OVERVIEW.eye.clone(), target: OVERVIEW.target.clone() };
      t0 = performance.now();
      return new Promise<void>((resolve) => (arrive = resolve));
    },
    jump(id) {
      if (!summits[id]) return;
      const v = vantage(id);
      eye.copy(v.eye);
      target.copy(v.target);
      from = { eye: eye.clone(), target: target.clone() };
    },
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      renderer.dispose();
      canvas.remove();
    },
  };
}
