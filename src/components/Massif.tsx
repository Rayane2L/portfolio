import { useEffect, useRef, useState } from 'react';
import { SKILLS } from '../data/content';
import type { Massif as MassifEngine } from '../montagne/massif3d';

// fanions décalés en hauteur sur petit écran, pour que les noms voisins ne se chevauchent pas
const TALL = new Set(['langages', 'cyber', 'web']);

function webgl2Available(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

/**
 * Massif enneigé : un sommet par catégorie de compétences. Cliquer un fanion y emmène la caméra
 * et affiche les compétences du sommet. Sans WebGL 2 le bloc ne s'affiche pas : la liste
 * des compétences, en dessous, reste la référence.
 */
export function Massif() {
  const box = useRef<HTMLDivElement>(null);
  const flags = useRef<Record<string, HTMLButtonElement | null>>({});
  const engine = useRef<MassifEngine | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'off'>('loading');
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || !webgl2Available()) {
      setState('off');
      return;
    }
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
              f.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
              f.style.visibility = p.visible ? 'visible' : 'hidden';
            }
          },
        });
        if (disposed) m.destroy();
        else {
          engine.current = m;
          setState('ready');
        }
      } catch (err) {
        console.warn('Massif 3D indisponible', err);
        if (!disposed) setState('off');
      }
    })();
    return () => {
      disposed = true;
      engine.current?.destroy();
    };
  }, []);

  function go(id: string | null) {
    setCurrent(id);
    engine.current?.focus(id);
  }

  if (state === 'off') return null;
  const group = SKILLS.find((g) => g.id === current);

  return (
    <div
      ref={box}
      onKeyDown={(e) => e.key === 'Escape' && go(null)}
      className="relative mb-8 h-[24rem] overflow-hidden sm:h-[min(72vh,40rem)] sm:min-h-[26rem] rounded-md border border-rule bg-[#18233a]"
    >
      {state === 'loading' && <p className="absolute inset-0 grid place-items-center text-sm text-dim">Chargement du massif…</p>}

      {state === 'ready' &&
        SKILLS.map((g) => (
          <button
            key={g.id}
            ref={(b) => {
              flags.current[g.id] = b;
            }}
            type="button"
            aria-pressed={current === g.id}
            onClick={() => go(current === g.id ? null : g.id)}
            className={`group absolute left-0 top-0 flex cursor-pointer flex-col items-center pb-0 transition-opacity duration-300 ${
              current && current !== g.id ? 'opacity-40 hover:opacity-100' : 'opacity-100'
            }`}
          >
            <span className="whitespace-nowrap rounded-sm border border-white/25 bg-[#0a0e18]/85 px-1.5 py-0.5 text-[0.6875rem] font-semibold sm:px-2.5 sm:py-1 sm:text-[0.8125rem] text-ink group-hover:border-white/60 group-aria-pressed:border-accent group-aria-pressed:text-white">
              {g.peak}
            </span>
            <span aria-hidden="true" className={`${TALL.has(g.id) ? 'h-11' : 'h-4'} w-px bg-white/50 sm:h-5`} />
          </button>
        ))}

      {state === 'ready' && (
        <div className="absolute inset-x-3 bottom-3 max-w-[30rem] rounded-md border border-white/15 bg-[#0a0e18]/90 p-4 sm:inset-x-auto sm:left-4 sm:bottom-4">
          {group ? (
            <>
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-base">{group.peak}</h3>
                <button type="button" onClick={() => go(null)} className="cursor-pointer text-sm text-link underline decoration-1 underline-offset-4 hover:text-ink">
                  Vue d’ensemble
                </button>
              </div>
              <p className="mt-2 text-[0.9375rem] text-soft">{group.items.join(' · ')}</p>
            </>
          ) : (
            <p className="text-[0.9375rem] text-soft">Choisissez un sommet pour voir ses compétences.</p>
          )}
        </div>
      )}
    </div>
  );
}
