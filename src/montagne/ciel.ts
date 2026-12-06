// Ciel de nuit : étoiles qui scintillent (taille, éclat et teinte variés, plus denses le long de
// la voie lactée, éteintes près de l'horizon) et étoiles filantes de temps en temps.
// Sans animation (prefers-reduced-motion), les étoiles restent fixes et aucune ne file.

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
  type Camera,
} from 'three';

const RADIUS = 180;

/** Générateur pseudo-aléatoire déterministe : le même ciel à chaque visite. */
export function seeded(seed: number) {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
}

// voie lactée : grand cercle qui monte de l'horizon (un peu à gauche du centre) vers le haut du
// ciel, entre le titre et la lune
const BAND_A = new Vector3(-0.3415, -0.052, -0.9387).normalize();
const BAND_B = new Vector3(0.198, 0.643, -0.74).normalize();
/** Normale du plan de la voie lactée et deux axes dans ce plan (le raccord tombe sous l'horizon). */
export const GALAXY = {
  normal: new Vector3().crossVectors(BAND_A, BAND_B).normalize(),
  u: new Vector3(),
  w: new Vector3(),
};
GALAXY.u.set(0, 1, 0).projectOnPlane(GALAXY.normal).normalize();
GALAXY.w.crossVectors(GALAXY.normal, GALAXY.u);

export function starField(pixelRatio: number): { points: Points; material: ShaderMaterial } {
  const rnd = seeded(7);
  const n = 3000;
  const pos = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const tint = new Float32Array(n * 3);
  const twinkle = new Float32Array(n * 2);
  const dir = new Vector3();
  for (let i = 0; i < n; ) {
    if (i < n * 0.36) {
      // près de la bande : angle le long du grand cercle, écart à peu près gaussien
      const a = rnd() * Math.PI * 2;
      const off = (rnd() + rnd() + rnd() - 1.5) * 0.12;
      dir.copy(GALAXY.u).multiplyScalar(Math.cos(a)).addScaledVector(GALAXY.w, Math.sin(a)).addScaledVector(GALAXY.normal, off).normalize();
    } else {
      // ailleurs : plus serrées vers le bas du ciel, la partie que l'on voit au-dessus des crêtes
      const az = rnd() * Math.PI * 2;
      const el = 0.01 + Math.pow(rnd(), 1.5) * 1.45;
      dir.set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az));
    }
    if (dir.y < 0.005) continue; // sous l'horizon : on retire
    pos.set([dir.x * RADIUS, dir.y * RADIUS, dir.z * RADIUS], i * 3);
    // beaucoup de petites étoiles, quelques brillantes
    const m = Math.pow(rnd(), 3.4);
    size[i] = 1.7 + m * 3.4;
    const glow = 0.45 + 0.55 * Math.pow(m, 0.5);
    // teinte : bleutée, blanche ou légèrement dorée
    const k = rnd();
    const c = k < 0.14 ? [1.0, 0.86, 0.7] : k < 0.5 ? [0.74, 0.83, 1.0] : [0.93, 0.95, 1.0];
    tint.set([c[0] * glow, c[1] * glow, c[2] * glow], i * 3);
    twinkle.set([rnd() * Math.PI * 2, 0.7 + rnd() * 2.6], i * 2);
    i++;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aSize', new BufferAttribute(size, 1));
  g.setAttribute('aTint', new BufferAttribute(tint, 3));
  g.setAttribute('aTwinkle', new BufferAttribute(twinkle, 2));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: pixelRatio } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute float aSize;
      attribute vec3 aTint;
      attribute vec2 aTwinkle;
      varying vec3 vColor;
      void main() {
        vec3 dir = normalize(position);
        // scintillement : deux fréquences mêlées, plus marqué près de l'horizon (air plus épais)
        float low = 1.0 - smoothstep(0.05, 0.5, dir.y);
        float tw = sin(uTime * aTwinkle.y + aTwinkle.x) * 0.6 + sin(uTime * aTwinkle.y * 2.3 + aTwinkle.x * 1.7) * 0.4;
        float k = 1.0 + tw * (0.18 + 0.2 * low);
        // juste au ras de l'horizon, l'air épais les éteint
        vColor = aTint * k * smoothstep(0.0, 0.05, dir.y);
        gl_PointSize = aSize * uPixelRatio * (0.9 + 0.1 * k);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = dot(p, p) * 4.0;
        float a = exp(-d * 2.6);
        gl_FragColor = vec4(vColor, a);
      }
    `,
  });
  const points = new Points(g, material);
  points.frustumCulled = false;
  return { points, material };
}

interface Meteor {
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  start: Vector3;
  dir: Vector3;
  speed: number;
  length: number;
  t0: number;
  duration: number;
}

/** Étoiles filantes : une traînée fine et brève, de temps en temps, au-dessus des sommets. */
export function shootingStars() {
  const rnd = seeded(97);
  const group = new Group();
  const geometry = new PlaneGeometry(1, 1);
  const pool: Meteor[] = [];
  for (let i = 0; i < 2; i++) {
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uAlpha: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform float uAlpha;
          varying vec2 vUv;
          void main() {
            float across = (vUv.y - 0.5) * 2.0;
            float tail = pow(vUv.x, 2.4) * exp(-across * across * 10.0);  // queue qui s'affine
            float head = exp(-pow((1.0 - vUv.x) * 26.0, 2.0) - across * across * 3.0); // tête brillante
            vec3 c = mix(vec3(0.62, 0.74, 1.0), vec3(1.0, 0.98, 0.94), vUv.x);
            gl_FragColor = vec4(c, (tail + head) * uAlpha);
          }
        `,
      }),
    );
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);
    pool.push({ mesh, start: new Vector3(), dir: new Vector3(), speed: 0, length: 0, t0: 0, duration: 0 });
  }

  let next = -1;
  const head = new Vector3();
  const center = new Vector3();
  const view = new Vector3();
  const side = new Vector3();
  const normal = new Vector3();

  function spawn(m: Meteor, now: number) {
    // départ dans la partie du ciel que l'on voit, au-dessus des crêtes
    const az = (rnd() - 0.5) * 0.9;
    const el = 0.09 + rnd() * 0.19;
    m.start.set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az));
    // direction : vers le bas, en biais d'un côté ou de l'autre
    const down = new Vector3(0, -1, 0).projectOnPlane(m.start).normalize();
    const across = new Vector3().crossVectors(m.start, down).normalize();
    const tilt = (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.7);
    m.dir.copy(down).multiplyScalar(Math.cos(tilt)).addScaledVector(across, Math.sin(tilt)).normalize();
    m.start.multiplyScalar(RADIUS - 10);
    m.speed = 60 + rnd() * 40;
    m.length = 14 + rnd() * 14;
    m.duration = 0.55 + rnd() * 0.5;
    m.t0 = now;
    m.mesh.visible = true;
  }

  function update(now: number, camera: Camera) {
    if (next < 0) next = now + 2500 + rnd() * 3000;
    if (now >= next) {
      const free = pool.find((m) => !m.mesh.visible);
      if (free) spawn(free, now);
      next = now + 4000 + rnd() * 7000;
    }
    for (const m of pool) {
      if (!m.mesh.visible) continue;
      const t = (now - m.t0) / 1000;
      const k = t / m.duration;
      if (k >= 1) {
        m.mesh.visible = false;
        continue;
      }
      const tail = Math.max(0.01, Math.min(m.length, m.speed * t));
      head.copy(m.start).addScaledVector(m.dir, m.speed * t);
      center.copy(head).addScaledVector(m.dir, -tail / 2);
      // panneau aligné sur la trajectoire, sa face tournée vers la caméra (normale = direction du regard)
      view.subVectors(camera.position, center).normalize();
      side.crossVectors(view, m.dir).normalize();
      normal.crossVectors(m.dir, side);
      m.mesh.matrix.makeBasis(m.dir, side, normal).scale(new Vector3(tail, 0.55, 1)).setPosition(center);
      m.mesh.matrixWorldNeedsUpdate = true;
      m.mesh.material.uniforms.uAlpha.value = Math.min(1, k / 0.12) * (1 - Math.max(0, (k - 0.55) / 0.45));
    }
  }

  return { group, update };
}
