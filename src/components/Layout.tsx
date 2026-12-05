import type { ReactNode } from 'react';
import { LINKS, type PageId } from '../data/content';

interface LayoutProps {
  page: PageId;
  children: ReactNode;
}

/** Largeur commune à l'en-tête, au contenu et au pied de page. */
export const container = 'mx-auto w-full max-w-[80rem] px-[max(1.25rem,env(safe-area-inset-left))] sm:px-8 lg:px-12';

export function Layout({ children }: LayoutProps) {
  return (
    <>
      <div id="nuages" aria-hidden="true" className="voile" />
      <a href="#contenu" className="absolute left-4 top-0 z-20 -translate-y-[120%] bg-panel px-4 py-2.5 text-ink focus:translate-y-0">
        Aller au contenu
      </a>

      <header className="border-b border-rule">
        <div className={`${container} flex items-center justify-between gap-x-8 py-2 sm:py-3`}>
          <a href="./index.html#nuages" className="inline-flex min-h-11 items-center gap-2 text-[0.9375rem] font-semibold text-ink no-underline hover:text-white">
            <span aria-hidden="true">←</span> Retour au massif
          </a>
          <span translate="no" className="text-sm text-dim">
            Rayane LALI
          </span>
        </div>
      </header>

      <main id="contenu" className={`${container} flex-1 pb-16`}>
        {children}
      </main>

      <footer className="border-t border-rule">
        <div className={`${container} flex flex-wrap items-center justify-between gap-x-6 py-4 text-sm text-dim`}>
          <p>Rayane LALI, Epitech Nice</p>
          <ul className="flex gap-6">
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
            <li>
              <a href={LINKS.email.href} className="inline-flex min-h-11 items-center text-dim">
                E-mail
              </a>
            </li>
          </ul>
        </div>
      </footer>
    </>
  );
}
