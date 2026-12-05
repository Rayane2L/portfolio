// Tout le texte du site. Règles : ne rien inventer, « autour de Nice », pas d'emojis.

export type PageId = 'index' | 'projets' | 'parcours' | 'competences' | 'contact';

export interface Destination {
  /** Page visée ; c'est aussi le repère du modèle 3D (« sommet-<id> », ou l'alpiniste pour contact). */
  id: Exclude<PageId, 'index'>;
  label: string;
  href: string;
}

/** Les montagnes de l'accueil, puis l'alpiniste. */
export const MOUNTAINS: Destination[] = [
  { id: 'parcours', label: 'Parcours', href: './parcours.html' },
  { id: 'projets', label: 'Projets', href: './projets.html' },
  { id: 'competences', label: 'Compétences', href: './competences.html' },
];
export const CLIMBER: Destination = { id: 'contact', label: 'Me contacter', href: './contact.html' };

export const LINKS = {
  github: { label: 'github.com/Rayane2L', href: 'https://github.com/Rayane2L' },
  linkedin: { label: 'linkedin.com/in/rayane-lali', href: 'https://www.linkedin.com/in/rayane-lali' },
  email: { label: 'rayail06@gmail.com', href: 'mailto:rayail06@gmail.com' },
} as const;

export const FOCUS = 'pentest · CTF · détection & réponse · sécurité réseau';
export const SEARCH = 'Stage et alternance en cybersécurité, autour de Nice (ou remote)';

export const BIO =
  'Étudiant en cybersécurité en 2e année de Bachelor à Epitech Nice. Ce qui me motive : comprendre comment les systèmes fonctionnent pour savoir comment les attaquer, et donc comment les protéger. Je m’entraîne sur HackTheBox et lors des CTF d’Epitech, et je documente ma méthodologie et mes write-ups sur GitHub.';

export interface RepoLink {
  label: string;
  href: string;
}

export interface Project {
  name: string;
  context?: string;
  description: string;
  stack?: string;
  /** Lien vers le code, ou mention (privé, stage…). */
  side: string | RepoLink;
}

export interface Domain {
  /** Nom du dossier affiché : « ls ./cyber ». */
  dir: string;
  label: string;
  projects: Project[];
}

const repo = (name: string): RepoLink => ({ label: `Rayane2L/${name}`, href: `https://github.com/Rayane2L/${name}` });

const PRIVE = 'privé';

export const DOMAINS: Domain[] = [
  {
    dir: 'cyber',
    label: 'Cybersécurité',
    projects: [
      {
        name: 'SentinelX',
        context: 'Epitech, binôme',
        description:
          'Volet cyber et détection d’une app de tickets : déploiement de Wazuh, règles de détection, plans d’attaque (bruteforce, SQLi, traversal, IDOR, SSRF, chaîné), runbooks, qualification d’alertes.',
        stack: 'Wazuh, Docker, Prometheus, Grafana',
        side: PRIVE,
      },
      {
        name: 'Atheris CTF',
        context: 'perso',
        description:
          'Plateforme CTF : chaque challenge est un système infecté par un serpent, chaque flag son antidote. 13 challenges écrits (crypto, forensic, réseau, web, Linux), mots de passe en Argon2id, déploiement durci (HTTPS, en-têtes de sécurité, réseaux séparés, conteneurs bornés).',
        stack: 'Next.js, TypeScript, PostgreSQL, Prisma, Docker, Caddy',
        side: PRIVE,
      },
      {
        name: 'CTF Exegol',
        context: 'Epitech',
        description: '12 machines Boot2Root : reconnaissance, exploitation, élévation de privilèges, un write-up par machine.',
        stack: 'Exegol, Nmap, Gobuster, curl, netcat, John, Python',
        side: repo('exegol-ctf-writeups'),
      },
      {
        name: 'OWASP Juice Shop',
        context: 'Epitech',
        description: '45 challenges (Broken Access Control, Injection, XSS, XXE, JWT…) avec méthodologie, risques et remédiation.',
        stack: 'Burp Suite',
        side: repo('owasp-juice-shop-writeups'),
      },
      {
        name: 'Needle in a Haystack',
        context: 'Epitech',
        description:
          'Enquête OSINT passive menée comme une mission client : journal de bord, registre de preuves, hypothèses concurrentes (ACH), mindmap et rapport final.',
        stack: 'OSINT, Python, Obsidian',
        side: PRIVE,
      },
      {
        name: 'OSINT Bootstrap',
        context: 'Epitech, binôme',
        description:
          'Audit de l’empreinte numérique d’un camarade, avec son consentement, et auto-audit : chaîne de pivots, niveau de confiance par information, recommandations. Challenges de géolocalisation.',
        stack: 'OSINT',
        side: PRIVE,
      },
      {
        name: 'Codename',
        context: 'Epitech',
        description: 'Durcissement d’un agent LLM et boîte à outils de prompt injection (cinq familles d’attaques).',
        stack: 'Ollama, Python',
        side: PRIVE,
      },
      {
        name: 'HackTheBox',
        context: 'perso',
        description: 'Entraînement sur des machines retired.',
        side: '',
      },
    ],
  },
  {
    dir: 'ia-data',
    label: 'IA et data',
    projects: [
      {
        name: 'Persona',
        context: 'Epitech',
        description:
          'Newsletter personnalisée sans interface : un chatbot inscrit l’utilisateur et apprend ses sujets, puis un LLM sélectionne et résume l’actualité, envoyée par e-mail ou sur Discord. Authentification, limitation de débit, commandes RGPD.',
        stack: 'n8n, IA générative, RSS, SMTP',
        side: PRIVE,
      },
      {
        name: 'ELIZA',
        context: 'Epitech',
        description: 'Bot Discord coach fitness et nutrition avec un LLM local.',
        stack: 'Python, Ollama (Llama 3), Discord',
        side: PRIVE,
      },
      {
        name: 'Bookworm',
        context: 'Epitech',
        description:
          'Moteur NLP en ligne de commande : transforme des livres du Projet Gutenberg en fiches pour éditeurs (diversité lexicale, mots-clés, entités nommées, résumé, livres similaires).',
        stack: 'Python, NLP',
        side: PRIVE,
      },
      {
        name: 'TARDIS',
        context: 'Epitech',
        description: 'Analyse et prédiction des retards SNCF (Random Forest) avec dashboard interactif.',
        stack: 'Python, pandas, scikit-learn, Streamlit, Jupyter',
        side: PRIVE,
      },
      {
        name: 'NextBuy',
        context: 'Epitech',
        description:
          'Analyse des commandes Instacart : insights métier (meilleures ventes, heures de commande, part du bio, premier article du panier) et modèles prédictifs.',
        stack: 'Python, pandas, scikit-learn, Plotly, Jupyter',
        side: PRIVE,
      },
      {
        name: 'Chatbot IA',
        context: 'stage Air France, 2023',
        description: 'Chatbot personnalisé basé sur l’API OpenAI.',
        stack: 'API OpenAI',
        side: 'stage',
      },
    ],
  },
  {
    dir: 'dev',
    label: 'Développement web et logiciel',
    projects: [
      {
        name: 'Jobryx',
        context: 'Epitech',
        description:
          'Moteur de recherche d’emploi tech : agrégation et nettoyage d’offres, extraction des compétences par IA, recherche en langage naturel. Rôle : backend et sécurité (JWT, RBAC, BDD).',
        stack: 'TypeScript, Node.js, React, PostgreSQL, Prisma, Docker',
        side: PRIVE,
      },
      {
        name: 'Mog Games',
        context: 'Epitech',
        description: 'Launcher commun et jeux 2D en Java orienté objet : un tower defense jouable et une ville 2D à explorer.',
        stack: 'Java 21, LibGDX, Gradle, JUnit',
        side: PRIVE,
      },
      {
        name: 'CodeWash',
        context: 'Epitech',
        description: 'Reprise d’un jeu existant : registre de dette technique priorisée, mesures, plan de traitement, journal des modifications et runbook.',
        stack: 'JavaScript, Node.js, Electron',
        side: PRIVE,
      },
      {
        name: 'eTodo',
        context: 'Epitech',
        description: 'Application fullstack de gestion de tâches avec authentification.',
        stack: 'Node.js, Express, JWT, MySQL, Docker',
        side: PRIVE,
      },
      {
        name: 'Portfolio',
        context: 'perso',
        description: 'Ce site : pages pré-rendues lisibles sans JavaScript, Content-Security-Policy stricte, aucune requête tierce.',
        stack: 'React, TypeScript, Tailwind, Vite',
        side: repo('portfolio'),
      },
      {
        name: 'Instagram Followback Checker',
        context: 'perso',
        description: 'Extension navigateur 100 % locale, privacy by design, licence MIT.',
        stack: 'JavaScript',
        side: repo('instagram-followback-checker'),
      },
      {
        name: 'Séances Team Nitro',
        context: 'perso',
        description: 'Séances d’athlé personnalisées, lues dans le Google Sheet du coach et envoyées sur WhatsApp.',
        stack: 'Apps Script, Google Sheets',
        side: 'privé',
      },
      {
        name: 'Tracker Air France',
        context: 'stage Air France, 2026',
        description: 'Suivi en temps réel des avions Air France.',
        side: 'stage',
      },
      {
        name: 'First Website',
        context: 'Epitech',
        description: 'CV en ligne modifiable : pages PHP reliées à une base SQL, conteneurisé.',
        stack: 'PHP, SQL, Docker',
        side: PRIVE,
      },
      {
        name: 'Digital Resume',
        context: 'Epitech',
        description: 'CV numérique interactif.',
        stack: 'HTML, CSS, JavaScript',
        side: PRIVE,
      },
      {
        name: 'Premier portfolio',
        context: 'Epitech',
        description: 'Premier site portfolio, avec CV.',
        stack: 'HTML, CSS, JavaScript',
        side: PRIVE,
      },
    ],
  },
  {
    dir: 'produit',
    label: 'Électronique et produit',
    projects: [
      {
        name: 'Voiture Arduino',
        context: 'PEIP2, binôme',
        description: 'Voiture pilotée à distance : quatre roues motorisées, trappes motorisées, démos de conduite et de livraison.',
        stack: 'Arduino, C++, électronique',
        side: '',
      },
      {
        name: 'Yowl',
        context: 'Epitech',
        description:
          'Démarche produit complète (recherche, personas, parcours utilisateur, wireframes, maquettes, retours, priorisation, pitch), puis MVP avec chat en temps réel.',
        stack: 'Next.js, TypeScript, FastAPI, Socket.IO',
        side: PRIVE,
      },
      {
        name: 'Écoscore',
        context: 'hackathon Epitech',
        description: 'Score écologique de A à E pour chaque commune française, calculé par piliers à partir de données publiques.',
        stack: 'HTML, CSS, JavaScript',
        side: PRIVE,
      },
    ],
  },
];

export interface Module {
  name: string;
  length: string;
  description: string;
  stack: string;
}

export const MODULES: Module[] = [
  {
    name: 'Piscine web',
    length: '11 jours',
    description: 'Bases du web, du shell et des bases de données (requêtes SQL sur une base de films).',
    stack: 'HTML, CSS, JavaScript, PHP, SQL, Shell',
  },
  {
    name: 'Wading Pool',
    length: '2 semaines',
    description: 'Premiers programmes en Python : pendu, mots aléatoires, nombres premiers.',
    stack: 'Python',
  },
  {
    name: 'Bootcamp data',
    length: '9 jours',
    description: 'JSON, CSV et SQLite, visualisation et cartes, API Flask, scraping, premiers modèles de classification.',
    stack: 'Python, pandas, matplotlib, seaborn, folium, Flask, BeautifulSoup, scikit-learn',
  },
  {
    name: 'Bootcamp POO',
    length: '10 jours',
    description: 'Héritage, interfaces, exceptions, design patterns (Composite, Decorator, Factory, Observer), annotations et mini-framework de tests.',
    stack: 'Java',
  },
];

export interface Fact {
  label: string;
  value: string;
}

export const FORMATION: Fact[] = [
  { label: 'école', value: 'Epitech Nice' },
  { label: 'diplôme', value: 'Bachelor Informatique - Cybersécurité (2e année)' },
  { label: 'période', value: '2025 – 2028' },
  { label: 'spécialité', value: 'Cybersécurité : pentest, CTF, détection & réponse, sécurité réseau' },
];

export interface Experience {
  period: string;
  title: string;
  description: string;
  place: string;
  short: string;
}

export const EXPERIENCES: Experience[] = [
  {
    period: 'juin 2026, 1 mois',
    title: 'Stagiaire, Air France',
    description: 'Développement d’un tracker en temps réel des avions Air France.',
    place: 'Sophia Antipolis, service développement',
    short: 'Stagiaire, Air France, juin 2026',
  },
  {
    period: 'février – août 2025',
    title: 'Réceptionniste de nuit, IBIS hotel',
    description: 'Accueil, petits-déjeuners, bar, problèmes techniques.',
    place: 'Nice',
    short: 'Réceptionniste de nuit, IBIS hotel, février – août 2025',
  },
  {
    period: 'juin 2023, 1 mois',
    title: 'Stagiaire, Air France',
    description: 'Chatbot IA personnalisé basé sur l’API OpenAI.',
    place: 'service développement',
    short: 'Stagiaire, Air France, juin 2023',
  },
];

export interface SkillGroup {
  /** Sommet du massif (nœud « sommet-<id> » de blender/massif.py). */
  id: string;
  /** Nom du sommet affiché sur son fanion. */
  peak: string;
  label: string;
  items: string[];
}

export const SKILLS: SkillGroup[] = [
  {
    id: 'cyber', peak: 'Cybersécurité', label: 'cybersécurité',
    items: ['Tests d’intrusion', 'CTF', 'Sécurité réseau', 'Active Directory', 'Détection (Wazuh)', 'OSINT', 'Sécurité des LLM', 'Burp Suite', 'Nmap', 'Wireshark', 'Exegol'],
  },
  { id: 'langages', peak: 'Langages', label: 'langages', items: ['Python', 'JavaScript', 'TypeScript', 'Java', 'C++', 'Bash', 'SQL', 'PHP', 'HTML / CSS'] },
  { id: 'web', peak: 'Web et back-end', label: 'web et back-end', items: ['React', 'Next.js', 'Node.js', 'Express', 'FastAPI', 'Flask', 'Prisma', 'PostgreSQL', 'MySQL', 'Tailwind CSS'] },
  { id: 'ia-data', peak: 'IA et data', label: 'IA et data', items: ['IA', 'Ollama', 'n8n', 'API OpenAI', 'NLP', 'pandas', 'scikit-learn', 'Streamlit', 'Jupyter'] },
  { id: 'infra', peak: 'Infra et outils', label: 'infra et outils', items: ['Linux', 'Docker', 'Git', 'Prometheus', 'Grafana', 'Caddy', 'Electron', 'LibGDX', 'three.js', 'Blender'] },
  { id: 'electronique', peak: 'Électronique', label: 'électronique', items: ['Arduino'] },
];

export const LANGUAGES: Fact[] = [
  { label: 'Français', value: 'natif' },
  { label: 'Anglais', value: 'C1' },
  { label: 'Espagnol', value: 'B2' },
];
