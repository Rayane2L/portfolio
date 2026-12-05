import type { JSX } from 'react';
import { BIO, DOMAINS, EXPERIENCES, FOCUS, FORMATION, LANGUAGES, LINKS, MODULES, SEARCH, SKILLS, type PageId } from './data/content';
import { Availability, Facts, PageTitle, Row, Rows, Section, Side, Stack } from './components/blocks';
import { Layout } from './components/Layout';
import { Massif } from './components/Massif';

const PROJECT_COUNT = DOMAINS.reduce((n, d) => n + d.projects.length, 0);
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

const button =
  'inline-flex min-h-11 items-center rounded-md px-5 text-[0.9375rem] font-semibold no-underline transition-colors duration-150 ease-out';

/* ---------- accueil ---------- */

function Home() {
  return (
    <>
      <section aria-label="Présentation rapide" className="pb-6 pt-16 sm:pt-24">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-dim">Cybersécurité · Epitech Nice</p>
        <h1 translate="no" className="mt-4 text-[clamp(2.75rem,7vw,5rem)] leading-[1.05] tracking-tight">
          Rayane LALI
        </h1>
        <p className="mt-4 text-[clamp(1.125rem,2vw,1.5rem)] text-soft">Étudiant en cybersécurité à Epitech Nice</p>
        <p className="mt-3 font-mono text-sm text-dim">{FOCUS}</p>

        <div className="mt-8">
          <Availability text={SEARCH} />
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <a href="./projets.html" className={`${button} bg-ink text-bg hover:bg-white hover:text-bg`}>
            Voir les projets
          </a>
          <a href="./contact.html" className={`${button} border border-rule-strong text-ink hover:border-soft hover:text-ink`}>
            Me contacter
          </a>
        </div>
      </section>

      <Section title="Présentation">
        <p className="max-w-[68ch] text-[1.0625rem] text-soft text-pretty">{BIO}</p>
      </Section>

      <Section title="Aperçu">
        <div className="grid gap-x-10 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
          <div>
            <h3 className="text-base">
              <a href="./projets.html">Projets</a>
            </h3>
            <ul className="mt-3 space-y-3 text-[0.9375rem]">
              {DOMAINS.map((d) => (
                <li key={d.dir}>
                  <p className="text-ink">
                    {d.label} <span className="font-mono text-xs text-dim">{d.projects.length}</span>
                  </p>
                  <p className="text-dim">{d.projects.map((p) => p.name).join(', ')}</p>
                </li>
              ))}
              <li>
                <p className="text-ink">
                  Modules Epitech <span className="font-mono text-xs text-dim">{MODULES.length}</span>
                </p>
                <p className="text-dim">{MODULES.map((m) => m.name).join(', ')}</p>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-base">
              <a href="./parcours.html">Parcours</a>
            </h3>
            <ul className="mt-3 space-y-3 text-[0.9375rem]">
              <li>
                <p className="text-ink">Formation</p>
                <p className="text-dim">Epitech Nice, Bachelor (2e année), 2025 – 2028</p>
              </li>
              <li>
                <p className="text-ink">Expériences</p>
                <ul className="text-dim">
                  {EXPERIENCES.map((e) => (
                    <li key={e.short}>{e.short}</li>
                  ))}
                </ul>
              </li>
              <li>
                <p className="text-ink">Langues</p>
                <p className="text-dim">{LANGUAGES.map((l) => `${l.label} (${l.value})`).join(', ')}</p>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-base">
              <a href="./contact.html">Contact</a>
            </h3>
            <ul className="mt-3 space-y-1 text-[0.9375rem]">
              {Object.values(LINKS).map((l) => (
                <li key={l.href}>
                  <a href={l.href} rel={l.href.startsWith('http') ? 'noopener noreferrer' : undefined} translate="no" className="inline-block py-1 [overflow-wrap:anywhere]">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>
    </>
  );
}

/* ---------- projets ---------- */

function Projects() {
  return (
    <>
      <PageTitle
        title="Projets"
        lead={`${PROJECT_COUNT} projets classés par domaine, cybersécurité d’abord, puis ${MODULES.length} modules d’apprentissage Epitech.`}
      />

      {DOMAINS.map((d) => (
        <Section key={d.dir} title={d.label} meta={plural(d.projects.length, 'projet')}>
          <Rows headers={['Projet', 'Ce qui a été fait', 'Code']}>
            {d.projects.map((p) => (
              <Row key={p.name}>
                <div>
                  <h3 translate="no" className="text-base">
                    {p.name}
                  </h3>
                  {p.context && <p className="mt-0.5 text-sm text-dim">{p.context}</p>}
                </div>
                <div>
                  <p className="max-w-[72ch] text-soft text-pretty">{p.description}</p>
                  {p.stack && <Stack>{p.stack}</Stack>}
                </div>
                <Side value={p.side} />
              </Row>
            ))}
          </Rows>
        </Section>
      ))}

      <Section title="Modules Epitech" meta={plural(MODULES.length, 'module')}>
        <Rows headers={['Module', 'Contenu', 'Stack']}>
          {MODULES.map((m) => (
            <Row key={m.name}>
              <div>
                <h3 className="text-base">{m.name}</h3>
                <p className="mt-0.5 text-sm text-dim">{m.length}</p>
              </div>
              <p className="max-w-[72ch] text-soft text-pretty">{m.description}</p>
              <p translate="no" className="font-mono text-[0.8125rem] text-accent">
                {m.stack}
              </p>
            </Row>
          ))}
        </Rows>
        <p className="mt-5 text-sm text-dim">Les dépôts Epitech et mes projets privés ne sont pas publics.</p>
      </Section>
    </>
  );
}

/* ---------- parcours ---------- */

function Background() {
  return (
    <>
      <PageTitle title="Parcours" />

      <Section title="Formation">
        <Facts items={FORMATION} />
      </Section>

      <Section title="Expériences">
        <Rows headers={['Période', 'Poste', 'Lieu']} ordered>
          {EXPERIENCES.map((e) => (
            <Row key={e.short}>
              <p className="font-mono text-[0.8125rem] text-dim tabular-nums">{e.period}</p>
              <div>
                <h3 className="text-base">{e.title}</h3>
                <p className="mt-1 max-w-[72ch] text-soft text-pretty">{e.description}</p>
              </div>
              <Side value={e.place} />
            </Row>
          ))}
        </Rows>
      </Section>

      <Section title="Compétences">
        <Massif />
        <dl className="divide-y divide-rule border-y border-rule">
          {SKILLS.map((g) => (
            <div key={g.label} className="grid gap-y-2 py-4 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-x-8">
              <dt className="font-mono text-[0.6875rem] uppercase leading-6 tracking-[0.12em] text-dim">{g.label}</dt>
              <dd className="text-[0.9375rem] text-soft">{g.items.join(' · ')}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Langues">
        <Facts items={LANGUAGES} />
      </Section>

      <Section title="Recherche">
        <Availability text={SEARCH}>
          <a href="./contact.html">Me contacter</a>
        </Availability>
      </Section>
    </>
  );
}

/* ---------- contact ---------- */

function Contact() {
  return (
    <>
      <PageTitle title="Contact" />

      <Section title="Recherche">
        <Availability text={SEARCH} />
      </Section>

      <Section title="Me contacter">
        <Facts
          big
          items={[
            { label: 'GitHub', value: LINKS.github.href },
            { label: 'LinkedIn', value: LINKS.linkedin.href },
            { label: 'E-mail', value: LINKS.email.href },
          ]}
          render={(item) => {
            const link = Object.values(LINKS).find((l) => l.href === item.value)!;
            return (
              <a href={link.href} rel={link.href.startsWith('http') ? 'noopener noreferrer' : undefined} translate="no" className="inline-block py-1">
                {link.label}
              </a>
            );
          }}
        />
      </Section>
    </>
  );
}

const PAGES: Record<PageId, () => JSX.Element> = { index: Home, projets: Projects, parcours: Background, contact: Contact };

export function App({ page }: { page: PageId }) {
  const Page = PAGES[page];
  return (
    <Layout page={page}>
      <Page />
    </Layout>
  );
}
