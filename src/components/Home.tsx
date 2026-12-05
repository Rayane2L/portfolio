import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { CLIMBER, LINKS, MOUNTAINS, type Destination } from '../data/content';
import type { Massif } from '../montagne/massif3d';

const RETURN_KEY = 'massif-depuis';

function webgl2Available(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

function readReturn(): string | null {
  try {
    const id = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    return id;
  } catch {
    return null;
  }
}

/**
 * Accueil : le massif enneigé. Chaque montagne mène à une page, l'alpiniste à Contact.
 * Sans JavaScript ou sans WebGL, l'image rendue dans Blender reste en fond et les
 * destinations s'affichent en liste au bas de l'écran.
 */
export function Home() {
  const stage = useRef<HTMLDivElement>(null);
  const flags = useRef<Record<string, HTMLAnchorElement | null>>({});
  const engine = useRef<Massif | null>(null);
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [veil, setVeil] = useState(false);

  useEffect(() => {
    const el = stage.current;
    if (!el || !webgl2Available()) return;
    let disposed = false;
    (async () => {
      try {
        const { createMassif } = await import('../montagne/massif3d');
        const m = await createMassif(el, {
          url: './models/massif.glb',
          onFrame(pos) {
            for (const [id, p] of Object.entries(pos)) {
              const f = flags.current[id];
              if (!f) continue;
              // le fanion reste entier à l'écran, même quand son sommet est près du bord
              const half = f.offsetWidth / 2 + 8;
              const x = Math.min(Math.max(p.x, half), el.clientWidth - half);
              f.style.transform = `translate(${x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
              f.style.visibility = p.visible ? 'visible' : 'hidden';
            }
          },
        });
        if (disposed) return m.destroy();
        engine.current = m;
        const from = readReturn();
        if (from) {
          m.jump(from);
          void m.focus(null);
        }
        setReady(true);
      } catch (err) {
        console.warn('Massif 3D indisponible', err);
      }
    })();
    // retour par le bouton Précédent : la page peut revenir du cache, figée au sommet
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        setLeaving(null);
        setVeil(false);
        void engine.current?.focus(null);
      }
    };
    addEventListener('pageshow', onShow);
    return () => {
      disposed = true;
      removeEventListener('pageshow', onShow);
      engine.current?.destroy();
    };
  }, []);

  async function climb(e: MouseEvent<HTMLAnchorElement>, d: Destination) {
    const m = engine.current;
    if (!m || leaving || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setLeaving(d.id);
    try {
      sessionStorage.setItem(RETURN_KEY, d.id);
    } catch {
      /* stockage indisponible : le retour se fera depuis la vue d'ensemble */
    }
    // les nuages se referment pendant la seconde moitié de l'ascension, la page s'ouvre dedans
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = reduce ? 0 : window.setTimeout(() => setVeil(true), 650);
    await m.focus(d.id);
    if (!reduce) await new Promise((r) => setTimeout(r, 450));
    clearTimeout(timer);
    location.href = reduce ? d.href : `${d.href}#nuages`;
  }

  const flag = (d: Destination, climber = false) => (
    <a
      key={d.id}
      ref={(a) => {
        flags.current[d.id] = a;
      }}
      href={d.href}
      onClick={(e) => void climb(e, d)}
      className={
        ready
          ? `group pointer-events-auto absolute left-0 top-0 flex flex-col items-center no-underline transition-opacity duration-500 ${
              leaving && leaving !== d.id ? 'pointer-events-none opacity-0' : 'opacity-100'
            }`
          : 'inline-flex min-h-11 items-center no-underline'
      }
    >
      <span
        className={`whitespace-nowrap rounded-sm border px-3 py-1.5 text-sm font-semibold text-ink transition-colors group-hover:border-white/70 group-hover:text-white sm:text-[0.9375rem] ${
          climber ? 'border-accent/70 bg-[#0b1220]/85' : 'border-white/30 bg-[#0b1220]/80'
        }`}
      >
        {d.label}
      </span>
      {ready && <span aria-hidden="true" className={`w-px bg-white/55 ${climber ? 'h-4' : 'h-7'}`} />}
    </a>
  );

  return (
    <div className="relative h-[100svh] min-h-[34rem] w-full overflow-hidden bg-[#0b1220]">
      <div id="nuages" aria-hidden="true" className={`voile ${veil ? 'voile-on' : ''}`} />
      <img
        src="./assets/massif.webp"
        alt=""
        width={1920}
        height={1080}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div ref={stage} aria-hidden="true" className={`absolute inset-0 transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`} />

      <header className={`pointer-events-none absolute inset-x-0 top-0 transition-opacity duration-500 ${leaving ? 'opacity-0' : 'opacity-100'} bg-gradient-to-b from-[#05070d]/80 to-transparent px-5 pb-10 pt-5 sm:px-10 sm:pt-8`}>
        <h1 translate="no" className="text-[clamp(1.75rem,min(5vw,7vh),3.5rem)] leading-tight tracking-tight">
          Rayane LALI
        </h1>
        <p className="mt-1 text-[clamp(1rem,1.6vw,1.25rem)] text-soft">Étudiant en cybersécurité à Epitech Nice</p>
      </header>

      <nav
        aria-label="Rubriques"
        className={ready ? 'pointer-events-none absolute inset-0' : 'absolute inset-x-0 bottom-16 flex flex-wrap justify-center gap-3 px-5'}
      >
        {!ready && <p className="w-full text-center text-sm text-soft">Choisissez votre montagne</p>}
        {MOUNTAINS.map((d) => flag(d))}
        {flag(CLIMBER, true)}
      </nav>

      <footer className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-x-6 bg-gradient-to-t from-[#05070d]/80 to-transparent px-5 pb-3 pt-8 text-sm text-dim sm:px-10">
        <p className={ready ? '' : 'invisible'}>Choisissez une montagne, ou rejoignez l’alpiniste.</p>
        <ul className="flex gap-5">
          <li>
            <a href={LINKS.github.href} rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-dim">
              GitHub
            </a>
          </li>
          <li>
            <a href={LINKS.linkedin.href} rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-dim">
              LinkedIn
            </a>
          </li>
        </ul>
      </footer>
    </div>
  );
}
