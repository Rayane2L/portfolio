import type { ReactNode } from 'react';
import { LINKS, NAV, type PageId } from '../data/content';

interface LayoutProps {
  page: PageId;
  children: ReactNode;
}

/** Largeur commune à l'en-tête, au contenu et au pied de page. */
export const container = 'mx-auto w-full max-w-[80rem] px-[max(1.25rem,env(safe-area-inset-left))] sm:px-8 lg:px-12';

export function Layout({ page, children }: LayoutProps) {
  return (
    <>
      <a href="#contenu" className="absolute left-4 top-0 z-20 -translate-y-[120%] bg-panel px-4 py-2.5 text-ink focus:translate-y-0">
        Aller au contenu
      </a>

      <header className="border-b border-rule">
        <div className={`${container} flex flex-wrap items-center justify-between gap-x-8 py-2 sm:py-3`}>
          <a href="./index.html" translate="no" className="inline-flex min-h-11 items-center font-semibold text-ink no-underline hover:text-ink">
            Rayane LALI
          </a>
          <nav aria-label="Navigation principale">
            <ul className="flex flex-wrap gap-x-5 sm:gap-x-7">
              {NAV.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.href}
                    aria-current={item.id === page ? 'page' : undefined}
                    className="inline-flex min-h-11 items-center text-[0.9375rem] text-dim no-underline hover:text-ink aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-[0.5em]"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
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
