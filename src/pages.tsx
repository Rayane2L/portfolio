import type { JSX } from 'react';
import { BIO, DOMAINS, EXPERIENCES, FORMATION, LANGUAGES, LINKS, MODULES, SEARCH, SKILLS, type PageId } from './data/content';
import { Availability, Facts, PageTitle, Row, Rows, Section, Side, Stack } from './components/blocks';
import { Layout } from './components/Layout';
import { Home } from './components/Home';

const PROJECT_COUNT = DOMAINS.reduce((n, d) => n + d.projects.length, 0);
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;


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

      <Section title="Présentation">
        <p className="max-w-[68ch] text-[1.0625rem] text-soft text-pretty">{BIO}</p>
      </Section>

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

/* ---------- compétences ---------- */

function Skills() {
  return (
    <>
      <PageTitle title="Compétences" />

      <Section title="Par domaine">
        <dl className="divide-y divide-rule border-y border-rule">
          {SKILLS.map((g) => (
            <div key={g.label} className="grid gap-y-2 py-4 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-x-8">
              <dt className="font-mono text-[0.6875rem] uppercase leading-6 tracking-[0.12em] text-dim">{g.label}</dt>
              <dd className="text-[0.9375rem] text-soft">{g.items.join(' · ')}</dd>
            </div>
          ))}
        </dl>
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

const PAGES: Record<Exclude<PageId, 'index'>, () => JSX.Element> = { projets: Projects, parcours: Background, competences: Skills, contact: Contact };

export function App({ page }: { page: PageId }) {
  if (page === 'index') return <Home />;
  const Page = PAGES[page];
  return (
    <Layout page={page}>
      <Page />
    </Layout>
  );
}
