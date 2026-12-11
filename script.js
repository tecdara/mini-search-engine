/**
 * script.js
 * Core Search Engine (Inverted Index, TF-IDF Ranking, Fuzzy Spell Correction,
 * Snippet Extraction, Safe Term Highlighting) + UI Controller.
 */

import {
  BUILTIN_DOCUMENTS,
  loadCustomDocuments,
  saveCustomDocuments,
} from './data.js';
import { TRANSLATIONS, getCategoryLabel } from './translations.js';

const THEME_STORAGE_KEY = 'kestrel_theme_v1';
const LANG_STORAGE_KEY = 'kestrel_lang_v1';
const HISTORY_STORAGE_KEY = 'kestrel_history_v1';
const MAX_HISTORY_ITEMS = 8;

/**
 * Common English stop-words ignored during standard indexing and query scoring.
 */
export const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'by', 'can',
  'could', 'did', 'do', 'does', 'for', 'from', 'had', 'has', 'have', 'he',
  'her', 'here', 'hers', 'him', 'his', 'how', 'i', 'if', 'in', 'into', 'is',
  'it', 'its', 'just', 'may', 'me', 'more', 'most', 'my', 'no', 'nor', 'not',
  'of', 'on', 'only', 'or', 'other', 'our', 'out', 'over', 'she', 'should',
  'so', 'some', 'such', 'than', 'that', 'the', 'their', 'them', 'then',
  'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too', 'under',
  'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who',
  'why', 'will', 'with', 'would', 'you', 'your',
]);

/**
 * Normalize and tokenize input text into lowercase alphanumeric/Unicode tokens.
 * @param {string} text
 * @param {{ removeStopWords?: boolean }} [options]
 * @returns {string[]}
 */
export function tokenize(text, { removeStopWords = true } = {}) {
  if (!text || typeof text !== 'string') return [];
  const matches = text.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  if (!matches) return [];
  if (!removeStopWords) return matches;
  return matches.filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

/**
 * Compute Levenshtein edit distance between two strings for fuzzy spell correction.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function levenshteinDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

/**
 * @typedef {Object} SearchDocument
 * @property {string} id
 * @property {string} title
 * @property {string} url
 * @property {string} category
 * @property {string} date
 * @property {string} [author]
 * @property {string} content
 * @property {boolean} [isCustom]
 */

/**
 * In-memory Inverted Index with TF-IDF + Title Match Boost ranking.
 */
export class InvertedIndex {
  constructor() {
    /** @type {Map<string, SearchDocument>} */
    this.documents = new Map();
    /** @type {Map<string, Map<string, { tf: number, titleTf: number }>>} */
    this.index = new Map();
    /** @type {Map<string, number>} */
    this.termCorpusFreq = new Map();
  }

  /**
   * Clear and rebuild the entire inverted index from an array of documents.
   * @param {Array<Object>} docs
   */
  rebuild(docs) {
    this.documents.clear();
    this.index.clear();
    this.termCorpusFreq.clear();
    for (const doc of docs) {
      this.addDocument(doc);
    }
  }

  /**
   * Add or replace a single document in the index in real time.
   * @param {Object} doc
   */
  addDocument(doc) {
    if (!doc || !doc.id) return;
    if (this.documents.has(doc.id)) {
      this.removeDocument(doc.id);
    }

    this.documents.set(doc.id, doc);
    const titleTokens = tokenize(doc.title || '', { removeStopWords: true });
    const bodyTokens = tokenize(doc.content || '', { removeStopWords: true });
    const urlTokens = tokenize(doc.url || '', { removeStopWords: true });

    /** @type {Map<string, { tf: number, titleTf: number }>} */
    const localCounts = new Map();

    for (const token of titleTokens) {
      const entry = localCounts.get(token) || { tf: 0, titleTf: 0 };
      entry.tf += 1;
      entry.titleTf += 1;
      localCounts.set(token, entry);
    }

    for (const token of [...bodyTokens, ...urlTokens]) {
      const entry = localCounts.get(token) || { tf: 0, titleTf: 0 };
      entry.tf += 1;
      localCounts.set(token, entry);
    }

    for (const [term, counts] of localCounts.entries()) {
      let postings = this.index.get(term);
      if (!postings) {
        postings = new Map();
        this.index.set(term, postings);
      }
      postings.set(doc.id, counts);
      this.termCorpusFreq.set(
        term,
        (this.termCorpusFreq.get(term) || 0) + counts.tf
      );
    }
  }

  /**
   * Remove a document cleanly from the inverted index.
   * @param {string} docId
   */
  removeDocument(docId) {
    if (!this.documents.has(docId)) return;
    this.documents.delete(docId);

    for (const [term, postings] of this.index.entries()) {
      const entry = postings.get(docId);
      if (entry) {
        postings.delete(docId);
        const nextFreq = (this.termCorpusFreq.get(term) || 0) - entry.tf;
        if (postings.size === 0 || nextFreq <= 0) {
          this.index.delete(term);
          this.termCorpusFreq.delete(term);
        } else {
          this.termCorpusFreq.set(term, nextFreq);
        }
      }
    }
  }

  /**
   * Execute a search query using TF-IDF scoring, title boost, and phrase bonus.
   * @param {string} rawQuery
   * @param {{ category?: string, sortBy?: 'relevance' | 'date' }} [options]
   */
  search(rawQuery, { category = 'All', sortBy = 'relevance' } = {}) {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const trimmed = (rawQuery || '').trim();
    if (!trimmed) {
      return { results: [], queryTerms: [], durationSec: 0, suggestion: null };
    }

    let queryTerms = tokenize(trimmed, { removeStopWords: true });
    if (queryTerms.length === 0) {
      queryTerms = tokenize(trimmed, { removeStopWords: false });
    }
    const uniqueTerms = Array.from(new Set(queryTerms));
    const totalDocs = Math.max(this.documents.size, 1);
    const normalizedPhrase = trimmed.toLowerCase();

    /** @type {Map<string, { score: number, matchedTerms: number }>} */
    const candidateScores = new Map();

    for (const term of uniqueTerms) {
      // Exact postings lookup
      const exactPostings = this.index.get(term);
      if (exactPostings) {
        const idf = Math.log(1 + totalDocs / exactPostings.size);
        for (const [docId, counts] of exactPostings.entries()) {
          const tfWeight = 1 + Math.log(counts.tf);
          const titleBoost = counts.titleTf > 0 ? 3.5 * idf * counts.titleTf : 0;
          const prev = candidateScores.get(docId) || { score: 0, matchedTerms: 0 };
          prev.score += tfWeight * idf + titleBoost;
          prev.matchedTerms += 1;
          candidateScores.set(docId, prev);
        }
      }

      // Partial prefix match fallback (for partial typing like "quant" -> "quantum")
      if (term.length >= 3) {
        for (const [indexedTerm, postings] of this.index.entries()) {
          if (indexedTerm !== term && indexedTerm.startsWith(term)) {
            const idf = Math.log(1 + totalDocs / postings.size);
            for (const [docId, counts] of postings.entries()) {
              const prev = candidateScores.get(docId) || { score: 0, matchedTerms: 0 };
              const partialScore = 0.45 * (1 + Math.log(counts.tf)) * idf;
              prev.score += partialScore;
              candidateScores.set(docId, prev);
            }
          }
        }
      }
    }

    const results = [];
    for (const [docId, stats] of candidateScores.entries()) {
      const doc = this.documents.get(docId);
      if (!doc) continue;
      if (category !== 'All' && doc.category !== category) continue;

      let finalScore = stats.score;
      // Multi-term coverage bonus
      if (uniqueTerms.length > 1) {
        finalScore *= 1 + stats.matchedTerms / uniqueTerms.length;
      }

      // Exact phrase match bonuses
      const titleLower = (doc.title || '').toLowerCase();
      const contentLower = (doc.content || '').toLowerCase();
      if (titleLower.includes(normalizedPhrase)) {
        finalScore += 6.0;
      }
      if (contentLower.includes(normalizedPhrase)) {
        finalScore += 2.0;
      }

      results.push({
        doc,
        score: Number(finalScore.toFixed(2)),
      });
    }

    results.sort((a, b) => {
      if (sortBy === 'date') {
        const dateCmp = String(b.doc.date || '').localeCompare(String(a.doc.date || ''));
        if (dateCmp !== 0) return dateCmp;
        return b.score - a.score;
      }
      if (b.score !== a.score) return b.score - a.score;
      return String(b.doc.date || '').localeCompare(String(a.doc.date || ''));
    });

    const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const durationSec = Math.max((end - start) / 1000, 0.001);

    const suggestion = results.length === 0 ? this.findDidYouMean(trimmed) : null;

    return {
      results,
      queryTerms: uniqueTerms,
      durationSec,
      suggestion,
    };
  }

  /**
   * Suggest a spell-corrected query if indexed vocabulary contains close matches.
   * @param {string} rawQuery
   * @returns {string | null}
   */
  findDidYouMean(rawQuery) {
    const tokens = tokenize(rawQuery, { removeStopWords: false });
    if (tokens.length === 0) return null;

    let changed = false;
    const corrected = tokens.map((token) => {
      if (this.index.has(token) || token.length < 3) return token;

      const maxDist = token.length <= 5 ? 1 : 2;
      let bestTerm = null;
      let bestDist = maxDist + 1;
      let bestFreq = -1;

      for (const candidate of this.index.keys()) {
        if (Math.abs(candidate.length - token.length) > maxDist) continue;
        const dist = levenshteinDistance(token, candidate);
        if (dist <= maxDist) {
          const freq = this.termCorpusFreq.get(candidate) || 0;
          if (dist < bestDist || (dist === bestDist && freq > bestFreq)) {
            bestDist = dist;
            bestTerm = candidate;
            bestFreq = freq;
          }
        }
      }

      if (bestTerm) {
        changed = true;
        return bestTerm;
      }
      return token;
    });

    return changed ? corrected.join(' ') : null;
  }

  /**
   * Generate live autocomplete suggestions combining recent history and corpus vocabulary.
   * @param {string} prefix
   * @param {string[]} history
   * @param {number} [limit]
   * @returns {Array<{ text: string, type: 'recent' | 'topic' }>}
   */
  getAutocompleteSuggestions(prefix, history = [], limit = 7) {
    const q = (prefix || '').trim().toLowerCase();
    /** @type {Array<{ text: string, type: 'recent' | 'topic' }>} */
    const suggestions = [];
    const seen = new Set();

    // 1. Matching recent history entries
    for (const item of history) {
      const lower = item.toLowerCase();
      if (!q || lower.includes(q)) {
        if (!seen.has(lower)) {
          seen.add(lower);
          suggestions.push({ text: item, type: 'recent' });
        }
      }
      if (suggestions.length >= limit) return suggestions;
    }

    if (!q) return suggestions;

    // 2. Document titles matching the typed query
    for (const doc of this.documents.values()) {
      const title = doc.title || '';
      const lowerTitle = title.toLowerCase();
      if (lowerTitle.includes(q) && !seen.has(lowerTitle)) {
        seen.add(lowerTitle);
        suggestions.push({ text: title, type: 'topic' });
      }
      if (suggestions.length >= limit) return suggestions;
    }

    // 3. Indexed vocabulary prefix matches sorted by corpus frequency
    const lastWord = q.split(/\s+/).pop() || q;
    const prefixContext = q.includes(' ')
      ? `${q.slice(0, q.lastIndexOf(' ') + 1)}`
      : '';

    const vocabMatches = [];
    for (const [term, freq] of this.termCorpusFreq.entries()) {
      if (term.startsWith(lastWord) && term !== lastWord) {
        vocabMatches.push({ term, freq });
      }
    }
    vocabMatches.sort((a, b) => b.freq - a.freq);

    for (const { term } of vocabMatches) {
      const fullSuggestion = `${prefixContext}${term}`;
      const lower = fullSuggestion.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        suggestions.push({ text: fullSuggestion, type: 'topic' });
      }
      if (suggestions.length >= limit) break;
    }

    return suggestions;
  }
}

/**
 * Extract the most relevant snippet window from a document around query terms.
 * @param {string} content
 * @param {string[]} queryTerms
 * @param {number} [maxLength]
 * @returns {string}
 */
export function extractSnippet(content, queryTerms, maxLength = 210) {
  if (!content) return '';
  if (content.length <= maxLength) return content;

  const lower = content.toLowerCase();
  let bestIndex = -1;

  for (const term of queryTerms) {
    const idx = lower.indexOf(term.toLowerCase());
    if (idx !== -1 && (bestIndex === -1 || idx < bestIndex)) {
      bestIndex = idx;
    }
  }

  if (bestIndex === -1) {
    const slice = content.slice(0, maxLength);
    const lastSpace = slice.lastIndexOf(' ');
    return `${lastSpace > 40 ? slice.slice(0, lastSpace) : slice}...`;
  }

  let start = Math.max(0, bestIndex - Math.floor(maxLength * 0.3));
  if (start > 0) {
    const nextSpace = content.indexOf(' ', start);
    if (nextSpace !== -1 && nextSpace - start < 20) {
      start = nextSpace + 1;
    }
  }

  let end = Math.min(content.length, start + maxLength);
  if (end < content.length) {
    const lastSpace = content.lastIndexOf(' ', end);
    if (lastSpace > start + 40) {
      end = lastSpace;
    }
  }

  const prefix = start > 0 ? '...' : '';
  const suffix = end < content.length ? '...' : '';
  return `${prefix}${content.slice(start, end).trim()}${suffix}`;
}

/**
 * Split text into plain and highlighted segments without HTML injection risks.
 * @param {string} text
 * @param {string[]} queryTerms
 * @returns {Array<{ text: string, match: boolean }>}
 */
export function getHighlightSegments(text, queryTerms) {
  if (!text) return [];
  const validTerms = (queryTerms || []).filter((t) => t && t.length >= 2);
  if (validTerms.length === 0) return [{ text, match: false }];

  const escaped = validTerms
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .sort((a, b) => b.length - a.length);

  const regex = new RegExp(`(${escaped.join('|')})`, 'giu');
  const parts = text.split(regex);
  const termSet = new Set(validTerms.map((t) => t.toLowerCase()));

  return parts
    .filter((part) => part.length > 0)
    .map((part) => {
      const lower = part.toLowerCase();
      const isMatch =
        termSet.has(lower) ||
        validTerms.some((t) => lower.startsWith(t.toLowerCase()));
      return { text: part, match: isMatch };
    });
}

/**
 * Render highlighted text safely into a DocumentFragment using <mark class="hl">.
 * @param {string} text
 * @param {string[]} queryTerms
 * @returns {DocumentFragment}
 */
export function buildHighlightedFragment(text, queryTerms) {
  const frag = document.createDocumentFragment();
  for (const seg of getHighlightSegments(text, queryTerms)) {
    if (seg.match) {
      const mark = document.createElement('mark');
      mark.className = 'hl';
      mark.textContent = seg.text;
      frag.appendChild(mark);
    } else {
      frag.appendChild(document.createTextNode(seg.text));
    }
  }
  return frag;
}

/* ==========================================================================
   Browser UI Controller
   ========================================================================== */
function initApp() {
  const engine = new InvertedIndex();
  let customDocs = loadCustomDocuments();
  let allDocs = [...BUILTIN_DOCUMENTS, ...customDocs];
  engine.rebuild(allDocs);

  let currentLang = loadPreference(LANG_STORAGE_KEY, 'en');
  if (!TRANSLATIONS[currentLang]) currentLang = 'en';
  let currentTheme = loadPreference(THEME_STORAGE_KEY, 'light');
  let searchHistory = loadHistory();

  let currentQuery = '';
  let currentCategory = 'All';
  let currentSort = 'relevance';
  let activeSuggestionIdx = -1;
  let currentSuggestions = [];
  let toastTimer = null;

  // DOM References
  const body = document.body;
  const htmlEl = document.documentElement;
  const brandHomeBtn = document.getElementById('brand-home-btn');
  const headerSearchSlot = document.getElementById('header-search-slot');
  const homeSearchAnchor = document.getElementById('home-search-anchor');
  const searchForm = document.getElementById('search-form');
  const searchInput = /** @type {HTMLInputElement} */ (document.getElementById('search-input'));
  const clearSearchBtn = document.getElementById('clear-search-btn');
  const autocompleteListbox = document.getElementById('autocomplete-listbox');

  const langSelect = /** @type {HTMLSelectElement} */ (document.getElementById('lang-select'));
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const openAddDocBtn = document.getElementById('open-add-doc-btn');

  const quickQueriesEl = document.getElementById('quick-queries');
  const recentHomeRow = document.getElementById('recent-home-row');
  const recentHomeLinks = document.getElementById('recent-home-links');
  const clearHistoryBtn = document.getElementById('clear-history-btn');

  const resultsStage = document.getElementById('results-stage');
  const categoryTabsEl = document.getElementById('category-tabs');
  const sortSelect = /** @type {HTMLSelectElement} */ (document.getElementById('sort-select'));
  const searchStatsEl = document.getElementById('search-stats');
  const didYouMeanBar = document.getElementById('did-you-mean-bar');
  const didYouMeanBtn = document.getElementById('did-you-mean-btn');
  const resultsListEl = document.getElementById('results-list');
  const emptyStateEl = document.getElementById('empty-state');
  const emptyStateTitle = document.getElementById('empty-state-title');
  const emptyStateDesc = document.getElementById('empty-state-desc');
  const footerIndexCount = document.getElementById('footer-index-count');

  // Add Document Modal Refs
  const addDocDialog = /** @type {HTMLDialogElement} */ (document.getElementById('add-doc-dialog'));
  const closeAddDocBtn = document.getElementById('close-add-doc-btn');
  const cancelAddDocBtn = document.getElementById('cancel-add-doc-btn');
  const addDocForm = /** @type {HTMLFormElement} */ (document.getElementById('add-doc-form'));
  const addDocError = document.getElementById('add-doc-error');
  const docTitleInput = /** @type {HTMLInputElement} */ (document.getElementById('doc-title-input'));
  const docUrlInput = /** @type {HTMLInputElement} */ (document.getElementById('doc-url-input'));
  const docCategorySelect = /** @type {HTMLSelectElement} */ (document.getElementById('doc-category-select'));
  const docContentInput = /** @type {HTMLTextAreaElement} */ (document.getElementById('doc-content-input'));
  const docFileInput = /** @type {HTMLInputElement} */ (document.getElementById('doc-file-input'));
  const fileFeedback = document.getElementById('file-upload-feedback');
  const savedDocsSection = document.getElementById('saved-custom-docs-section');
  const savedDocsHeading = document.getElementById('saved-docs-heading');
  const savedDocsList = document.getElementById('saved-custom-docs-list');

  // Reader Modal Refs
  const readerDialog = /** @type {HTMLDialogElement} */ (document.getElementById('reader-dialog'));
  const closeReaderBtn = document.getElementById('close-reader-btn');
  const readerUrlEl = document.getElementById('reader-url');
  const readerTitleEl = document.getElementById('reader-title');
  const readerMetaEl = document.getElementById('reader-meta');
  const readerBodyEl = document.getElementById('reader-body');
  const toastBanner = document.getElementById('toast-banner');

  function loadPreference(key, fallback) {
    try {
      return localStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  }

  function savePreference(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore storage failures
    }
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveHistory(items) {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage failures
    }
  }

  function addToHistory(query) {
    const clean = query.trim();
    if (!clean) return;
    searchHistory = [
      clean,
      ...searchHistory.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, MAX_HISTORY_ITEMS);
    saveHistory(searchHistory);
    renderHomeRecentSearches();
  }

  function showToast(message) {
    if (!toastBanner) return;
    toastBanner.textContent = message;
    toastBanner.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBanner.classList.add('hidden');
    }, 3000);
  }

  function applyTheme(theme) {
    currentTheme = theme === 'dark' ? 'dark' : 'light';
    htmlEl.classList.toggle('dark', currentTheme === 'dark');
    themeToggleBtn.setAttribute('aria-pressed', String(currentTheme === 'dark'));
    savePreference(THEME_STORAGE_KEY, currentTheme);
  }

  function applyTranslations(lang) {
    currentLang = TRANSLATIONS[lang] ? lang : 'en';
    const dict = TRANSLATIONS[currentLang];
    savePreference(LANG_STORAGE_KEY, currentLang);

    htmlEl.setAttribute('lang', currentLang);
    htmlEl.setAttribute('dir', dict.dir);
    langSelect.value = currentLang;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key && dict[key]) {
        el.textContent = dict[key];
      }
    });

    searchInput.placeholder = dict.searchPlaceholder;
    brandHomeBtn.setAttribute('aria-label', dict.brandTitle);
    clearSearchBtn.setAttribute('aria-label', dict.clearSearch);
    themeToggleBtn.setAttribute('aria-label', dict.themeToggleLabel);
    langSelect.setAttribute('aria-label', dict.languageLabel);
    closeAddDocBtn.setAttribute('aria-label', dict.closeModal);
    closeReaderBtn.setAttribute('aria-label', dict.closeModal);

    docTitleInput.placeholder = dict.fieldTitlePlaceholder;
    docUrlInput.placeholder = dict.fieldUrlPlaceholder;
    docContentInput.placeholder = dict.fieldContentPlaceholder;

    footerIndexCount.textContent = dict.footerNotice.replace('{total}', String(allDocs.length));

    renderCategoryTabs();
    renderSavedCustomDocs();

    if (body.classList.contains('view-results')) {
      runSearchAndRender({ recordHistory: false });
    }
  }

  function switchView(mode) {
    if (mode === 'results') {
      if (searchForm.parentElement !== headerSearchSlot) {
        headerSearchSlot.appendChild(searchForm);
      }
      body.classList.remove('view-home');
      body.classList.add('view-results');
      resultsStage.classList.remove('hidden');
    } else {
      if (searchForm.parentElement !== homeSearchAnchor) {
        homeSearchAnchor.appendChild(searchForm);
      }
      body.classList.remove('view-results');
      body.classList.add('view-home');
      resultsStage.classList.add('hidden');
      closeAutocomplete();
      renderHomeRecentSearches();
    }
  }

  function renderHomeRecentSearches() {
    recentHomeLinks.innerHTML = '';
    if (searchHistory.length === 0) {
      recentHomeRow.classList.add('hidden');
      return;
    }

    recentHomeRow.classList.remove('hidden');
    for (const term of searchHistory.slice(0, 5)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-query-btn';
      btn.textContent = term;
      btn.addEventListener('click', () => {
        executeQuery(term);
      });
      recentHomeLinks.appendChild(btn);
    }
  }

  function renderCategoryTabs() {
    const categories = ['All', 'Programming', 'Science', 'History', 'Design', 'Custom Docs'];
    categoryTabsEl.innerHTML = '';

    for (const cat of categories) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'category-tab';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(currentCategory === cat));
      btn.dataset.category = cat;
      btn.textContent = getCategoryLabel(cat, currentLang);
      btn.addEventListener('click', () => {
        currentCategory = cat;
        renderCategoryTabs();
        runSearchAndRender({ recordHistory: false });
      });
      categoryTabsEl.appendChild(btn);
    }
  }

  function renderAutocomplete() {
    const dict = TRANSLATIONS[currentLang];
    const value = searchInput.value;
    currentSuggestions = engine.getAutocompleteSuggestions(value, searchHistory, 7);
    activeSuggestionIdx = -1;

    if (currentSuggestions.length === 0) {
      closeAutocomplete();
      return;
    }

    autocompleteListbox.innerHTML = '';
    currentSuggestions.forEach((item, idx) => {
      const li = document.createElement('li');
      li.id = `ac-opt-${idx}`;
      li.className = 'autocomplete-item';
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');

      const mainWrap = document.createElement('span');
      mainWrap.className = 'autocomplete-main';

      const iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      iconSvg.setAttribute('width', '15');
      iconSvg.setAttribute('height', '15');
      iconSvg.setAttribute('viewBox', '0 0 24 24');
      iconSvg.setAttribute('fill', 'none');
      iconSvg.setAttribute('stroke', 'currentColor');
      iconSvg.setAttribute('stroke-width', '2');
      iconSvg.classList.add('autocomplete-icon');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute(
        'd',
        item.type === 'recent'
          ? 'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2'
          : 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.3-4.3'
      );
      iconSvg.appendChild(path);

      const textSpan = document.createElement('span');
      textSpan.className = 'autocomplete-text';
      textSpan.textContent = item.text;

      mainWrap.appendChild(iconSvg);
      mainWrap.appendChild(textSpan);

      const typeSpan = document.createElement('span');
      typeSpan.className = 'autocomplete-type';
      typeSpan.textContent =
        item.type === 'recent' ? dict.suggestionRecent : dict.suggestionTopic;

      li.appendChild(mainWrap);
      li.appendChild(typeSpan);

      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        executeQuery(item.text);
      });

      autocompleteListbox.appendChild(li);
    });

    autocompleteListbox.classList.remove('hidden');
    searchInput.setAttribute('aria-expanded', 'true');
  }

  function closeAutocomplete() {
    autocompleteListbox.classList.add('hidden');
    searchInput.setAttribute('aria-expanded', 'false');
    searchInput.removeAttribute('aria-activedescendant');
    activeSuggestionIdx = -1;
  }

  function updateClearButton() {
    clearSearchBtn.classList.toggle('hidden', searchInput.value.length === 0);
  }

  function executeQuery(queryText) {
    currentQuery = queryText.trim();
    searchInput.value = currentQuery;
    updateClearButton();
    closeAutocomplete();

    if (!currentQuery) {
      switchView('results');
      runSearchAndRender({ recordHistory: false });
      return;
    }

    switchView('results');
    runSearchAndRender({ recordHistory: true });
  }

  function runSearchAndRender({ recordHistory = false } = {}) {
    const dict = TRANSLATIONS[currentLang];
    const trimmed = currentQuery.trim();

    if (!trimmed) {
      resultsListEl.innerHTML = '';
      didYouMeanBar.classList.add('hidden');
      searchStatsEl.textContent = '';
      emptyStateTitle.textContent = dict.noResultsTitle;
      emptyStateDesc.textContent = dict.emptyQueryHint.replace('{total}', String(allDocs.length));
      emptyStateEl.classList.remove('hidden');
      return;
    }

    if (recordHistory) {
      addToHistory(trimmed);
    }

    const { results, queryTerms, durationSec, suggestion } = engine.search(trimmed, {
      category: currentCategory,
      sortBy: currentSort,
    });

    const formattedTime = durationSec.toFixed(3);
    if (results.length === 1) {
      searchStatsEl.textContent = dict.statsSingleTemplate.replace('{time}', formattedTime);
    } else {
      searchStatsEl.textContent = dict.statsTemplate
        .replace('{count}', String(results.length))
        .replace('{time}', formattedTime);
    }

    if (suggestion && results.length === 0) {
      didYouMeanBtn.textContent = suggestion;
      didYouMeanBar.classList.remove('hidden');
    } else {
      didYouMeanBar.classList.add('hidden');
    }

    resultsListEl.innerHTML = '';

    if (results.length === 0) {
      emptyStateTitle.textContent = dict.noResultsTitle;
      emptyStateDesc.textContent = dict.noResultsDesc;
      emptyStateEl.classList.remove('hidden');
      return;
    }

    emptyStateEl.classList.add('hidden');

    for (const { doc, score } of results) {
      const article = document.createElement('article');
      article.className = 'result-item';

      const urlP = document.createElement('p');
      urlP.className = 'result-url';
      urlP.textContent = doc.url;

      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.className = 'result-title-btn';
      titleBtn.appendChild(buildHighlightedFragment(doc.title, queryTerms));
      titleBtn.addEventListener('click', () => openReaderModal(doc, queryTerms));

      const metaDiv = document.createElement('div');
      metaDiv.className = 'result-meta';

      const catSpan = document.createElement('span');
      catSpan.textContent = getCategoryLabel(doc.category, currentLang);
      metaDiv.appendChild(catSpan);

      const sep1 = document.createElement('span');
      sep1.className = 'result-meta-sep';
      sep1.setAttribute('aria-hidden', 'true');
      sep1.textContent = '·';
      metaDiv.appendChild(sep1);

      const dateSpan = document.createElement('span');
      dateSpan.textContent = doc.date;
      metaDiv.appendChild(dateSpan);

      const sep2 = document.createElement('span');
      sep2.className = 'result-meta-sep';
      sep2.setAttribute('aria-hidden', 'true');
      sep2.textContent = '·';
      metaDiv.appendChild(sep2);

      const scoreSpan = document.createElement('span');
      scoreSpan.textContent = `${dict.relevanceScoreLabel} ${score.toFixed(2)}`;
      metaDiv.appendChild(scoreSpan);

      if (doc.isCustom) {
        const sep3 = document.createElement('span');
        sep3.className = 'result-meta-sep';
        sep3.setAttribute('aria-hidden', 'true');
        sep3.textContent = '·';
        metaDiv.appendChild(sep3);

        const customSpan = document.createElement('span');
        customSpan.textContent = dict.customBadge;
        metaDiv.appendChild(customSpan);
      }

      const snippetP = document.createElement('p');
      snippetP.className = 'result-snippet';
      const snippetText = extractSnippet(doc.content, queryTerms, 215);
      snippetP.appendChild(buildHighlightedFragment(snippetText, queryTerms));

      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'result-actions';

      const readBtn = document.createElement('button');
      readBtn.type = 'button';
      readBtn.className = 'result-action-link';
      readBtn.textContent = dict.readFullDoc;
      readBtn.addEventListener('click', () => openReaderModal(doc, queryTerms));
      actionsDiv.appendChild(readBtn);

      if (doc.isCustom) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'result-action-link result-delete-link';
        delBtn.textContent = dict.deleteDocButton;
        delBtn.addEventListener('click', () => deleteCustomDocument(doc.id));
        actionsDiv.appendChild(delBtn);
      }

      article.appendChild(urlP);
      article.appendChild(titleBtn);
      article.appendChild(metaDiv);
      article.appendChild(snippetP);
      article.appendChild(actionsDiv);
      resultsListEl.appendChild(article);
    }
  }

  function openReaderModal(doc, queryTerms) {
    readerUrlEl.textContent = doc.url;
    readerTitleEl.textContent = '';
    readerTitleEl.appendChild(buildHighlightedFragment(doc.title, queryTerms));
    readerMetaEl.textContent = `${getCategoryLabel(doc.category, currentLang)} · ${doc.date}${
      doc.author ? ` · ${doc.author}` : ''
    }`;
    readerBodyEl.textContent = '';
    readerBodyEl.appendChild(buildHighlightedFragment(doc.content, queryTerms));
    readerDialog.showModal();
  }

  function renderSavedCustomDocs() {
    const dict = TRANSLATIONS[currentLang];
    if (customDocs.length === 0) {
      savedDocsSection.classList.add('hidden');
      savedDocsList.innerHTML = '';
      return;
    }

    savedDocsSection.classList.remove('hidden');
    savedDocsHeading.textContent = dict.savedDocsHeading.replace(
      '{count}',
      String(customDocs.length)
    );
    savedDocsList.innerHTML = '';

    for (const doc of customDocs) {
      const li = document.createElement('li');
      li.className = 'saved-doc-row';

      const info = document.createElement('div');
      info.className = 'saved-doc-info';

      const titleP = document.createElement('p');
      titleP.className = 'saved-doc-title';
      titleP.textContent = doc.title;

      const metaP = document.createElement('p');
      metaP.className = 'saved-doc-meta';
      metaP.textContent = `${getCategoryLabel(doc.category, currentLang)} · ${doc.date}`;

      info.appendChild(titleP);
      info.appendChild(metaP);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'delete-doc-btn';
      delBtn.textContent = dict.deleteDocButton;
      delBtn.setAttribute('aria-label', `${dict.deleteDocButton}: ${doc.title}`);
      delBtn.addEventListener('click', () => deleteCustomDocument(doc.id));

      li.appendChild(info);
      li.appendChild(delBtn);
      savedDocsList.appendChild(li);
    }
  }

  function deleteCustomDocument(docId) {
    const dict = TRANSLATIONS[currentLang];
    customDocs = customDocs.filter((d) => d.id !== docId);
    saveCustomDocuments(customDocs);
    allDocs = [...BUILTIN_DOCUMENTS, ...customDocs];
    engine.removeDocument(docId);

    footerIndexCount.textContent = dict.footerNotice.replace('{total}', String(allDocs.length));
    renderSavedCustomDocs();
    if (body.classList.contains('view-results')) {
      runSearchAndRender({ recordHistory: false });
    }
    showToast(dict.toastDocDeleted);
  }

  function openAddDocModal() {
    addDocError.classList.add('hidden');
    addDocError.textContent = '';
    fileFeedback.classList.add('hidden');
    fileFeedback.textContent = '';
    renderSavedCustomDocs();
    addDocDialog.showModal();
    docTitleInput.focus();
  }

  // Event Listeners
  brandHomeBtn.addEventListener('click', () => {
    currentQuery = '';
    searchInput.value = '';
    updateClearButton();
    switchView('home');
  });

  langSelect.addEventListener('change', (e) => {
    const target = /** @type {HTMLSelectElement} */ (e.target);
    applyTranslations(target.value);
  });

  themeToggleBtn.addEventListener('click', () => {
    applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
  });

  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (activeSuggestionIdx >= 0 && currentSuggestions[activeSuggestionIdx]) {
      executeQuery(currentSuggestions[activeSuggestionIdx].text);
    } else {
      executeQuery(searchInput.value);
    }
  });

  searchInput.addEventListener('input', () => {
    updateClearButton();
    renderAutocomplete();
  });

  searchInput.addEventListener('focus', () => {
    if (searchInput.value.trim().length > 0 || searchHistory.length > 0) {
      renderAutocomplete();
    }
  });

  searchInput.addEventListener('keydown', (e) => {
    if (autocompleteListbox.classList.contains('hidden')) return;
    const items = autocompleteListbox.querySelectorAll('.autocomplete-item');
    if (items.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeSuggestionIdx = (activeSuggestionIdx + 1) % items.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeSuggestionIdx = (activeSuggestionIdx - 1 + items.length) % items.length;
    } else if (e.key === 'Escape') {
      closeAutocomplete();
      return;
    } else {
      return;
    }

    items.forEach((item, idx) => {
      const isSelected = idx === activeSuggestionIdx;
      item.classList.toggle('active', isSelected);
      item.setAttribute('aria-selected', String(isSelected));
      if (isSelected) {
        searchInput.setAttribute('aria-activedescendant', item.id);
      }
    });
  });

  document.addEventListener('click', (e) => {
    if (!searchForm.contains(/** @type {Node} */ (e.target))) {
      closeAutocomplete();
    }
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    currentQuery = '';
    updateClearButton();
    closeAutocomplete();
    searchInput.focus();
  });

  quickQueriesEl.querySelectorAll('.quick-query-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.getAttribute('data-query') || '';
      executeQuery(q);
    });
  });

  clearHistoryBtn.addEventListener('click', () => {
    searchHistory = [];
    saveHistory([]);
    renderHomeRecentSearches();
  });

  sortSelect.addEventListener('change', () => {
    currentSort = sortSelect.value === 'date' ? 'date' : 'relevance';
    runSearchAndRender({ recordHistory: false });
  });

  didYouMeanBtn.addEventListener('click', () => {
    const suggested = didYouMeanBtn.textContent || '';
    if (suggested) executeQuery(suggested);
  });

  // Add Custom Document Modal Handlers
  openAddDocBtn.addEventListener('click', openAddDocModal);
  closeAddDocBtn.addEventListener('click', () => addDocDialog.close());
  cancelAddDocBtn.addEventListener('click', () => addDocDialog.close());
  closeReaderBtn.addEventListener('click', () => readerDialog.close());

  // Close dialogs when clicking backdrop
  [addDocDialog, readerDialog].forEach((dlg) => {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  });

  docFileInput.addEventListener('change', () => {
    const file = docFileInput.files && docFileInput.files[0];
    if (!file) return;
    const dict = TRANSLATIONS[currentLang];
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      docContentInput.value = text;
      if (!docTitleInput.value.trim()) {
        docTitleInput.value = file.name.replace(/\.[^.]+$/, '');
      }
      fileFeedback.textContent = dict.uploadSuccess.replace('{filename}', file.name);
      fileFeedback.classList.remove('hidden');
    };
    reader.readAsText(file);
  });

  addDocForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const dict = TRANSLATIONS[currentLang];
    const title = docTitleInput.value.trim();
    const content = docContentInput.value.trim();
    const rawUrl = docUrlInput.value.trim();
    const category = docCategorySelect.value || 'Custom Docs';

    if (!title) {
      addDocError.textContent = dict.validationTitleRequired;
      addDocError.classList.remove('hidden');
      docTitleInput.focus();
      return;
    }

    if (!content) {
      addDocError.textContent = dict.validationContentRequired;
      addDocError.classList.remove('hidden');
      docContentInput.focus();
      return;
    }

    addDocError.classList.add('hidden');
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'document';

    const newDoc = {
      id: `custom-${Date.now()}`,
      title,
      url: rawUrl || `local://notes/${slug}`,
      category,
      date: new Date().toISOString().slice(0, 10),
      author: dict.customBadge,
      content,
      isCustom: true,
    };

    customDocs = [newDoc, ...customDocs];
    saveCustomDocuments(customDocs);
    allDocs = [...BUILTIN_DOCUMENTS, ...customDocs];
    engine.addDocument(newDoc);

    addDocForm.reset();
    fileFeedback.classList.add('hidden');
    addDocDialog.close();

    footerIndexCount.textContent = dict.footerNotice.replace('{total}', String(allDocs.length));
    showToast(dict.toastDocAdded);

    if (body.classList.contains('view-results')) {
      runSearchAndRender({ recordHistory: false });
    }
  });

  // Initial Hydration
  applyTheme(currentTheme);
  applyTranslations(currentLang);
  renderHomeRecentSearches();
  updateClearButton();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
}
