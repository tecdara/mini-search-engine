/**
 * data.js
 * Built-in document corpus for Kestrel Search plus localStorage persistence
 * helpers for user-created custom documents.
 */

export const CUSTOM_DOCS_STORAGE_KEY = 'kestrel_custom_documents_v1';

/**
 * Valid document categories used across the corpus and filter tabs.
 * @type {readonly string[]}
 */
export const CATEGORIES = [
  'Programming',
  'Science',
  'History',
  'Design',
  'Custom Docs',
];

/**
 * Rich built-in corpus of articles, technical documentation, and reference pages.
 * Dates follow ISO-8601 (YYYY-MM-DD) for deterministic chronological sorting.
 */
export const BUILTIN_DOCUMENTS = [
  {
    id: 'doc-1',
    title: 'How Inverted Indexes Power Full-Text Search Engines',
    url: 'https://docs.kestrel.dev/architecture/inverted-index',
    category: 'Programming',
    date: '2026-11-18',
    author: 'Elena Rostova',
    content:
      'An inverted index is the core data structure behind modern full-text search engines. Instead of scanning every document linearly on each query, an inverted index maps each unique normalized token to a postings list of document identifiers, term frequencies, and character positions. During indexing, text passes through tokenization, lowercase normalization, punctuation stripping, and stop-word filtering. At query time, looking up postings lists intersects or unions candidate documents in sub-millisecond time, allowing TF-IDF or BM25 scoring to rank the most relevant pages immediately.',
  },
  {
    id: 'doc-2',
    title: 'TF-IDF Term Weighting and Relevance Ranking Explained',
    url: 'https://docs.kestrel.dev/ranking/tf-idf-guide',
    category: 'Programming',
    date: '2026-10-29',
    author: 'Marcus Chen',
    content:
      'Term Frequency-Inverse Document Frequency (TF-IDF) is a numerical statistic that reflects how important a word is to a document within a larger corpus. Term frequency rewards documents where a query keyword appears repeatedly, often with sub-linear logarithmic scaling so long documents do not unfairly dominate. Inverse document frequency penalizes common words that appear in nearly every page while boosting rare, discriminative terms. Combining body TF-IDF with title match boosts and phrase proximity yields intuitive, accurate search rankings.',
  },
  {
    id: 'doc-3',
    title: 'Modern JavaScript ES6+ Modules, Async/Await, and Event Loop',
    url: 'https://developer.webcraft.org/guides/javascript-es6-modules',
    category: 'Programming',
    date: '2026-12-01',
    author: 'Priya Nair',
    content:
      'ECMAScript 6 introduced native static module imports and exports, block-scoped let and const bindings, arrow functions, destructuring, and classes. Paired with Promises and async/await syntax, JavaScript applications can orchestrate asynchronous I/O, Fetch API requests, and Web Workers without blocking the single-threaded main event loop. Understanding microtask queues versus macrotask queues prevents subtle race conditions in interactive web interfaces and client-side search controllers.',
  },
  {
    id: 'doc-4',
    title: 'Building Accessible Autocomplete Comboboxes with Keyboard Support',
    url: 'https://a11y.standards.io/patterns/combobox-autocomplete',
    category: 'Programming',
    date: '2026-09-14',
    author: 'David Alverez',
    content:
      'A well-engineered search autocomplete dropdown supports seamless mouse and keyboard navigation. Users expect ArrowDown and ArrowUp keys to move focus highlight across suggestions, Enter to execute the highlighted query, and Escape to dismiss the suggestion listbox. Using semantic ARIA attributes such as role="combobox", aria-expanded, aria-controls, and aria-activedescendant ensures screen readers announce live suggestion counts clearly.',
  },
  {
    id: 'doc-5',
    title: 'Levenshtein Edit Distance for Fuzzy Spell Correction ("Did You Mean?")',
    url: 'https://algorithms.cs.edu/strings/levenshtein-distance',
    category: 'Programming',
    date: '2026-08-22',
    author: 'Hannah Lindqvist',
    content:
      'When a search query yields zero exact matches due to a typo, fuzzy string matching recovers intent gracefully. The Levenshtein edit distance measures the minimum number of single-character insertions, deletions, or substitutions required to transform one word into another. By comparing an unknown query token against the indexed vocabulary, a search engine can suggest "Did you mean?" corrections in a few milliseconds using dynamic programming.',
  },
  {
    id: 'doc-6',
    title: 'Quantum Entanglement and Bell Inequality Experiments',
    url: 'https://physics.observatory.org/quantum/entanglement-bell-tests',
    category: 'Science',
    date: '2026-11-05',
    author: 'Dr. Kenji Takahashi',
    content:
      'Quantum entanglement links the quantum states of two or more particles so that measuring one particle instantaneously correlates with the state of its partner regardless of spatial separation. John Stewart Bell formulated mathematical inequalities showing that no local hidden-variable theory can reproduce all predictions of quantum mechanics. Loophole-free Bell test experiments using entangled photons have consistently confirmed quantum correlations, laying the groundwork for quantum cryptography and distributed quantum networks.',
  },
  {
    id: 'doc-7',
    title: 'CRISPR-Cas9 Gene Editing: Mechanisms and Therapeutic Frontiers',
    url: 'https://biomed.journal.org/genetics/crispr-cas9-overview',
    category: 'Science',
    date: '2026-07-19',
    author: 'Dr. Sofia Mendes',
    content:
      'Originally discovered as an adaptive immune defense in bacteria against bacteriophages, CRISPR-Cas9 acts as programmable molecular scissors. A synthetic guide RNA directs the Cas9 endonuclease to a complementary DNA sequence adjacent to a PAM motif, creating a precise double-strand break. Researchers now use base editing and prime editing derivatives to correct single-nucleotide mutations responsible for sickle cell disease and inherited metabolic disorders.',
  },
  {
    id: 'doc-8',
    title: 'James Webb Space Telescope: Infrared Views of Early Galaxies',
    url: 'https://astro.spacearchive.net/missions/jwst-deep-field',
    category: 'Science',
    date: '2026-10-08',
    author: 'Dr. Tariq Al-Mansoor',
    content:
      'Operating from the Sun-Earth L2 Lagrange point, the James Webb Space Telescope observes the universe primarily in near-infrared and mid-infrared wavelengths. Because cosmic expansion stretches ultraviolet and visible light from distant galaxies into the infrared spectrum (cosmological redshift), JWST reveals star formation only a few hundred million years after the Big Bang and analyzes exoplanet atmospheres through transmission spectroscopy.',
  },
  {
    id: 'doc-9',
    title: 'Thermodynamics, Entropy, and the Arrow of Time',
    url: 'https://physics.observatory.org/statistical/entropy-arrow-of-time',
    category: 'Science',
    date: '2026-05-30',
    author: 'Dr. Clara Novak',
    content:
      'The second law of thermodynamics states that the total entropy of an isolated system never decreases over time. Ludwig Boltzmann connected macroscopic entropy to statistical mechanics by counting the number of microstates corresponding to a given macrostate. This statistical asymmetry explains why heat flows spontaneously from hot bodies to cold ones and why physical processes exhibit a directional arrow of time even though fundamental microscopic laws are time-reversible.',
  },
  {
    id: 'doc-10',
    title: 'The Library of Alexandria and Ancient Information Catalogs',
    url: 'https://history.chronicle.org/antiquity/library-of-alexandria',
    category: 'History',
    date: '2026-06-12',
    author: 'Prof. Julian Vance',
    content:
      'Founded under the Ptolemaic dynasty in Egypt, the Great Library of Alexandria aspired to collect all written knowledge of the Mediterranean and Near Eastern worlds. Scholar Callimachus created the Pinakes, a monumental 120-volume bibliographic catalog organizing papyrus scrolls by genre, author biography, and opening lines—an early ancestor of modern library classification and information retrieval systems.',
  },
  {
    id: 'doc-11',
    title: 'Gutenberg Movable Type and the European Printing Revolution',
    url: 'https://history.chronicle.org/renaissance/gutenberg-printing-press',
    category: 'History',
    date: '2026-04-03',
    author: 'Miriam Goldstein',
    content:
      'Around 1440 in Mainz, Johannes Gutenberg combined reusable metal movable type, an oil-based ink, and a mechanical screw press adapted from winemaking. Printing drastically reduced the cost of reproducing books, accelerated literacy across Europe, standardized vernacular languages, and enabled scientific findings to be verified and cited rapidly across borders.',
  },
  {
    id: 'doc-12',
    title: 'Ada Lovelace, the Analytical Engine, and Early Computing',
    url: 'https://history.chronicle.org/computing/ada-lovelace-analytical-engine',
    category: 'History',
    date: '2026-09-27',
    author: 'Nadia Okafor',
    content:
      'In 1843, mathematician Ada Lovelace published extensive notes on Charles Babbage’s proposed Analytical Engine, including a step-by-step algorithm for computing Bernoulli numbers. Beyond arithmetic calculation, Lovelace envisioned that a general-purpose symbolic machine could manipulate music, language, and abstract symbols according to formal rules—anticipating modern software engineering by more than a century.',
  },
  {
    id: 'doc-13',
    title: 'The Silk Road: Trade Networks, Paper, and Cultural Exchange',
    url: 'https://history.chronicle.org/trade/silk-road-routes',
    category: 'History',
    date: '2026-03-19',
    author: 'Kenan Yilmaz',
    content:
      'Spanning oasis towns from Chang’an across Central Asia to the Mediterranean, the Silk Road carried far more than silk textiles. Merchants, diplomats, and scholars transmitted papermaking technology, astronomical tables, spices, glassware, and mathematical numerals across empires, transforming urban economies and intellectual traditions from Samarkand to Baghdad and Venice.',
  },
  {
    id: 'doc-14',
    title: 'CSS Logical Properties for Right-to-Left (RTL) Web Layouts',
    url: 'https://design.systemcraft.io/css/logical-properties-rtl',
    category: 'Design',
    date: '2026-11-24',
    author: 'Layla Haddad',
    content:
      'Supporting multilingual interfaces such as Arabic and Hebrew requires flipping horizontal layout flow without duplicating entire stylesheets. CSS logical properties replace physical directions like margin-left and padding-right with flow-relative equivalents: margin-inline-start, padding-inline-end, and inset-inline-start. Combined with dir="rtl" on the root HTML element, icons, search bars, and sidebars mirror naturally.',
  },
  {
    id: 'doc-15',
    title: 'Typography Hierarchy, Optical Sizing, and Tabular Numerals',
    url: 'https://design.systemcraft.io/typography/hierarchy-tabular-nums',
    category: 'Design',
    date: '2026-08-11',
    author: 'Oliver Park',
    content:
      'Readable digital interfaces rely on clear typographic scale, comfortable 65-character line lengths, and consistent baseline rhythm. When displaying search counts, response latencies, or financial tables, enabling font-variant-numeric: tabular-nums ensures digits share equal horizontal width so columns align cleanly without layout jitter as numbers update dynamically.',
  },
  {
    id: 'doc-16',
    title: 'Designing Calm Dark Mode Palettes with WCAG Contrast',
    url: 'https://design.systemcraft.io/color/dark-mode-contrast',
    category: 'Design',
    date: '2026-10-15',
    author: 'Sana Kapoor',
    content:
      'Effective dark mode interfaces avoid pure #000000 black backgrounds paired with harsh #FFFFFF text, which cause halation and eye strain. Instead, deep slate surfaces (#0B1120 and #131C31) paired with soft off-white body copy (#E2E8F0) maintain strong WCAG AA contrast while preserving subtle elevation boundaries through hairline borders.',
  },
];

/**
 * Load user-added custom documents from localStorage safely.
 * Returns an empty array if storage is unavailable or invalid.
 * @returns {Array<Object>}
 */
export function loadCustomDocuments() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_DOCS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Persist custom documents into localStorage.
 * @param {Array<Object>} docs
 */
export function saveCustomDocuments(docs) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_DOCS_STORAGE_KEY, JSON.stringify(docs));
  } catch {
    // Ignore quota errors cleanly
  }
}
