import type { ReactNode } from 'react';
import type { Fact, RepoLink } from '../data/content';

/* ---------- titres ---------- */

interface PageTitleProps {
  title: string;
  lead?: string;
}

export function PageTitle({ title, lead }: PageTitleProps) {
  return (
    <div className="pb-4 pt-14 sm:pt-20">
      <h1 className="text-[clamp(2.25rem,5vw,3.5rem)] tracking-tight">{title}</h1>
      {lead && <p className="mt-4 max-w-[62ch] text-lg text-soft text-pretty">{lead}</p>}
    </div>
  );
}

interface SectionProps {
  title: string;
  /** Petite ligne sous le titre, par exemple un nombre de projets. */
  meta?: string;
  children: ReactNode;
}

/** Section : titre à gauche sur grand écran, contenu à droite. */
export function Section({ title, meta, children }: SectionProps) {
  return (
    <section className="mt-12 border-t border-rule pt-8 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-12">
      <div className="mb-6 lg:mb-0">
        <h2 className="text-lg">{title}</h2>
        {meta && <p className="mt-1 font-mono text-xs text-dim">{meta}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/* ---------- listes en colonnes ---------- */

interface RowsProps {
  headers: [string, string, string];
  ordered?: boolean;
  children: ReactNode;
}

export const rowGrid = 'grid gap-x-8 gap-y-1.5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,3.2fr)_minmax(0,1.5fr)] md:items-baseline';

export function Rows({ headers, ordered, children }: RowsProps) {
  const List = ordered ? 'ol' : 'ul';
  return (
    <>
      <div aria-hidden="true" className={`${rowGrid} hidden border-b border-rule-strong pb-2.5 font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-dim md:grid`}>
        {headers.map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
      <List className="border-t border-rule md:border-t-0">{children}</List>
    </>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <li className={`${rowGrid} border-b border-rule py-5 [&>*]:min-w-0`}>{children}</li>;
}

export function Stack({ children }: { children: ReactNode }) {
  return (
    <p translate="no" className="mt-2 font-mono text-[0.8125rem] text-accent">
      {children}
    </p>
  );
}

interface SideProps {
  value: string | RepoLink;
}

/** Colonne de droite : lien vers le dépôt, ou mention (privé, stage…). */
export function Side({ value }: SideProps) {
  return (
    <p className="font-mono text-[0.8125rem] text-dim [overflow-wrap:anywhere]">
      {typeof value === 'string' ? (
        value
      ) : (
        <a href={value.href} rel="noopener noreferrer" translate="no" className="inline-block py-1">
          {value.label}
        </a>
      )}
    </p>
  );
}

/* ---------- faits clés ---------- */

interface FactsProps {
  items: Fact[];
  big?: boolean;
  render?: (item: Fact) => ReactNode;
}

export function Facts({ items, big, render }: FactsProps) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-x-6 gap-y-5 sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] sm:gap-x-10 sm:gap-y-6">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-dim">{item.label}</dt>
          <dd className={`mt-1.5 [overflow-wrap:anywhere] ${big ? 'text-lg sm:text-xl' : 'text-[1.0625rem]'}`}>{render ? render(item) : item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ---------- disponibilité ---------- */

export function Availability({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="inline-flex max-w-full flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md border border-rule-strong px-4 py-3">
      <span className="font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-accent">Recherche</span>
      <span className="text-pretty">{text}</span>
      {children}
    </div>
  );
}
