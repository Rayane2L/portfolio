// Massif enneigé au clair de lune (modèle : blender/massif.py).
// Le glb contient le relief érodé, la chaîne lointaine, l'alpiniste, le feu de camp (bûches,
// pierres) et un nœud vide par sommet. Blender précalcule par sommet la neige, l'occlusion
// ambiante et l'écoulement (attribut couleur) ; la lumière de lune et celle du feu, le grain et le
// scintillement de la neige, les strates de la roche et le contre-jour de l'alpiniste sont calculés ici.
// Le ciel (étoiles, étoiles filantes), la brume et les flammes ont leurs modules : ciel.ts, brume.ts, feu.ts.
// Repères : « sommet-<page> » pour chaque montagne, « alpiniste-tete » pour Contact, « feu-flamme » pour le feu.

import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  CanvasTexture,
  Color,
  DepthTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createBrume, type Shared } from './brume';
import { GALAXY, shootingStars, starField } from './ciel';
import { createFeu, type FireLight } from './feu';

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
/** Brume éclairée par la lune. */
const MIST = new Color('#b4c3de');
const MOON_DIR = new Vector3(-0.55, 0.62, 0.56).normalize();
/** Direction du disque lunaire dans le ciel (la lumière, elle, vient de face). */
const MOON_SKY = new Vector3(0.42, 0.2, -0.88).normalize();

// vue d'ensemble : cadrée pour que tous les sommets tiennent dans la largeur (voir fitOverview)
const MASSIF_X = [-10.6, 9.4];
const OVERVIEW = { eye: new Vector3(0, 6.2, 19.5), target: new Vector3(0, 2.6, -3) };

// lumière du feu de camp, partagée par le relief, l'alpiniste, les bûches et la brume
const FIRE_LIGHT = /* glsl */ `
  uniform vec3 uFirePos;
  uniform vec3 uFire;
  // éclairage du feu sur une facette : diffus, qui décroît vite et s'arrête à quelques unités
  vec3 fireLight(vec3 world, vec3 n) {
    vec3 toFire = uFirePos - world;
    float d = length(toFire);
    float reach = (1.0 - smoothstep(1.5, 7.0, d)) / (1.0 + d * d * 1.1);
    return uFire * (0.8 * max(dot(n, toFire / d), 0.0) + 0.2) * reach;
  }
`;

const terrainMaterial = (fire: FireLight, time: { value: number }) =>
  new ShaderMaterial({
    uniforms: {
      uMoon: { value: MOON_DIR },
      uFog: { value: FOG },
      uTime: time,
      uFirePos: { value: fire.pos },
      uFire: { value: fire.color },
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
      ${FIRE_LIGHT}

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
        // feu de camp : flaque de lumière chaude sur la neige autour du foyer
        color += base * fireLight(vWorld, n);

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

        // atmosphère : perspective aérienne au loin, voile sombre au fond des creux
        // (la brume claire et mouvante est dessinée par brume.ts)
        float aerial = 1.0 - exp(-vDepth * 0.024);
        float drift = vnoise(vWorld.xz * 0.3 + vec2(uTime * 0.03, uTime * 0.012));
        float hollow = (1.0 - smoothstep(0.0, 1.4, vWorld.y + (drift - 0.5) * 0.8)) * 0.3;
        color = mix(color, uFog, clamp(max(aerial, hollow), 0.0, 0.9));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });

// alpiniste et feu de camp : couleurs par sommet (attribut « tint », venu de Blender), lune,
// contre-jour et lumière du feu ; pour le foyer, les braises rougeoient d'elles-mêmes
const climberMaterial = (fire: FireLight, embers: number) =>
  new ShaderMaterial({
    uniforms: { uMoon: { value: MOON_DIR }, uFirePos: { value: fire.pos }, uFire: { value: fire.color }, uEmbers: { value: embers } },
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
      uniform float uEmbers;
      varying vec3 vWorld;
      varying vec3 vTint;
      ${FIRE_LIGHT}
      void main() {
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        vec3 v = normalize(cameraPosition - vWorld);
        if (dot(n, v) < 0.0) n = -n;
        float rim = pow(1.0 - max(dot(n, v), 0.0), 2.0);
        float moon = max(dot(n, uMoon), 0.0);
        vec3 color = vTint * (vec3(0.2, 0.23, 0.32) + moon * vec3(0.5, 0.55, 0.68)) + rim * vec3(0.14, 0.19, 0.3);
        color += vTint * fireLight(vWorld, n) * 2.0;
        color += uEmbers * vTint * smoothstep(0.6, 0.78, vTint.r) * (0.7 * uFire + 0.12);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });

/** Couleurs par sommet (tenue, bûches, pierres) : COLOR_0 du glb, ramené à trois composantes. */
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

/** Dôme du ciel : dégradé vers l'horizon et voie lactée diffuse, éteinte près de la lune. */
function sky(): Mesh {
  const mat = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: SKY_TOP },
      uHorizon: { value: SKY_HORIZON },
      uGalN: { value: GALAXY.normal },
      uGalU: { value: GALAXY.u },
      uGalW: { value: GALAXY.w },
      uMoonDir: { value: MOON_SKY },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uGalN;
      uniform vec3 uGalU;
      uniform vec3 uGalW;
      uniform vec3 uMoonDir;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = mix(uHorizon, uTop, smoothstep(-0.02, 0.45, d.y));
        // voie lactée : bande marbrée le long d'un grand cercle (raccord du motif sous l'horizon)
        float off = dot(d, uGalN);
        float ang = atan(dot(d, uGalW), dot(d, uGalU));
        float clump = 0.6 * vnoise(vec2(ang * 9.0, off * 30.0)) + 0.4 * vnoise(vec2(ang * 23.0, off * 70.0));
        float band = exp(-off * off / 0.012) * (0.3 + 0.9 * clump);
        float dim = smoothstep(-0.01, 0.08, d.y) * (1.0 - 0.75 * smoothstep(0.8, 0.97, dot(d, uMoonDir)));
        c += vec3(0.5, 0.58, 0.8) * 0.08 * band * dim;
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  return new Mesh(new SphereGeometry(200, 32, 16), mat);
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
  // disque placé en haut à droite du ciel, derrière le massif
  g.position.copy(MOON_SKY).multiplyScalar(150);
  return g;
}

// position de l'alpiniste (repère three, voir blender/massif.py : OUTCROP)
const CLIMBER_AT = new Vector3(3.5, 2.8, 5.0);
// couche réservée au rendu de profondeur : relief, alpiniste, bûches (ce qui cache la brume)
const SOLID = 1;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export async function createMassif(container: HTMLElement, { url, onFrame }: MassifOptions): Promise<Massif> {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setClearColor(SKY_HORIZON);
  const canvas = renderer.domElement;
  canvas.className = 'absolute inset-0 block h-full w-full';
  canvas.setAttribute('aria-hidden', 'true');

  // profondeur du relief, rendue avant chaque image : la brume s'y fond au lieu de couper la pente
  const depthTarget = new WebGLRenderTarget(1, 1);
  depthTarget.depthTexture = new DepthTexture(1, 1);
  const depthOnly = new MeshBasicMaterial({ colorWrite: false });

  const fire: FireLight = { pos: new Vector3(0, -100, 0), color: new Color(0, 0, 0) };
  const shared: Shared = {
    uDepth: { value: depthTarget.depthTexture },
    uResolution: { value: new Vector2(1, 1) },
    uNear: { value: 0.1 },
    uFar: { value: 400 },
    uTime: { value: 0 },
    uMist: { value: MIST },
    uFog: { value: FOG },
    uFirePos: { value: fire.pos },
    uFire: { value: fire.color },
  };

  const scene = new Scene();
  const stars = starField(renderer.getPixelRatio());
  const meteors = shootingStars();
  const brume = createBrume(shared, CLIMBER_AT);
  scene.add(sky(), stars.points, meteors.group, moon(), brume.group);

  const gltf = await new GLTFLoader().loadAsync(url);
  const summits: Record<string, Vector3> = {};
  const material = terrainMaterial(fire, shared.uTime);
  const climber = climberMaterial(fire, 0);
  const hearth = climberMaterial(fire, 1);
  const anchors: { fire?: Vector3 } = {};
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o: Object3D) => {
    o.layers.enable(SOLID);
    if ((o as Mesh).isMesh) {
      // le nom peut être porté par le nœud parent du maillage
      let kind = 'relief';
      for (let p: Object3D | null = o; p; p = p.parent) if (p.name === 'alpiniste' || p.name === 'feu') kind = p.name;
      if (kind === 'relief') bakeFrom(o as Mesh);
      else tintFrom(o as Mesh);
      (o as Mesh).material = kind === 'alpiniste' ? climber : kind === 'feu' ? hearth : material;
    }
    const m = /^sommet-(.+)$/.exec(o.name);
    if (m) summits[m[1]] = o.getWorldPosition(new Vector3());
    if (o.name === 'alpiniste-tete') summits.contact = o.getWorldPosition(new Vector3());
    if (o.name === 'feu-flamme') anchors.fire = o.getWorldPosition(new Vector3());
  });
  scene.add(gltf.scene);
  const feu = anchors.fire ? createFeu(anchors.fire, fire, renderer.getPixelRatio()) : null;
  if (feu) scene.add(feu.group);
  container.prepend(canvas);

  const camera = new PerspectiveCamera(36, 1, 0.1, 400);
  shared.uNear.value = camera.near;
  shared.uFar.value = camera.far;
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
    renderer.getDrawingBufferSize(shared.uResolution.value);
    // la profondeur sert seulement à adoucir la brume : la demi-résolution suffit
    depthTarget.setSize(Math.max(1, Math.round(shared.uResolution.value.x / 2)), Math.max(1, Math.round(shared.uResolution.value.y / 2)));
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
    // sans animation, tout reste figé : brume, étoiles, flammes ; pas d'étoile filante
    if (!reduceMotion) {
      shared.uTime.value = now / 1000;
      stars.material.uniforms.uTime.value = now / 1000;
      brume.update(now, dt);
      meteors.update(now, camera);
    }
    feu?.update(reduceMotion ? 0 : now);
    // très léger balancement, comme une respiration de la caméra
    const sway = reduceMotion ? 0 : Math.sin(now / 4200) * 0.18;
    camera.position.set(eye.x + sway, eye.y + sway * 0.3, eye.z);
    camera.lookAt(target);

    // 1. profondeur du relief seul ; 2. la scène complète, brume fondue contre cette profondeur
    camera.layers.set(SOLID);
    scene.overrideMaterial = depthOnly;
    renderer.setRenderTarget(depthTarget);
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    renderer.setRenderTarget(null);
    camera.layers.set(0);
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
      depthTarget.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
