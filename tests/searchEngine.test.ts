import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN_DOCUMENTS } from '../data.js';
import { TRANSLATIONS } from '../translations.js';
import {
  InvertedIndex,
  tokenize,
  levenshteinDistance,
  extractSnippet,
  getHighlightSegments,
} from '../script.js';

test('tokenize normalizes lowercase and removes stop words', () => {
  const tokens = tokenize('The Inverted Index in a Search Engine!');
  assert.deepEqual(tokens, ['inverted', 'index', 'search', 'engine']);
});

test('InvertedIndex ranks title-matched documents above body-only mentions', () => {
  const index = new InvertedIndex();
  index.rebuild(BUILTIN_DOCUMENTS);

  const { results } = index.search('inverted index');
  assert.ok(results.length > 0);
  assert.equal(results[0].doc.id, 'doc-1');
});

test('InvertedIndex filters by category and sorts by newest date', () => {
  const index = new InvertedIndex();
  index.rebuild(BUILTIN_DOCUMENTS);

  const { results: scienceOnly } = index.search('quantum', { category: 'Science' });
  assert.ok(scienceOnly.length >= 1);
  assert.ok(scienceOnly.every((r) => r.doc.category === 'Science'));

  const { results: byDate } = index.search('theories or history or science or quantum or design', {
    sortBy: 'date',
  });
  for (let i = 1; i < byDate.length; i += 1) {
    assert.ok(byDate[i - 1].doc.date >= byDate[i].doc.date);
  }
});

test('InvertedIndex addDocument and removeDocument update results in real time', () => {
  const index = new InvertedIndex();
  index.rebuild(BUILTIN_DOCUMENTS);

  index.addDocument({
    id: 'custom-99',
    title: 'Zephyr Microkernel Architecture',
    url: 'notes/zephyr',
    category: 'Custom Docs',
    date: '2026-12-10',
    content: 'Zephyr deterministic scheduling and real-time interrupt latency.',
    isCustom: true,
  });

  const found = index.search('zephyr');
  assert.equal(found.results.length, 1);
  assert.equal(found.results[0].doc.id, 'custom-99');

  index.removeDocument('custom-99');
  const afterRemove = index.search('zephyr');
  assert.equal(afterRemove.results.length, 0);
});

test('findDidYouMean suggests closest indexed word using Levenshtein distance', () => {
  assert.equal(levenshteinDistance('quantum', 'quantm'), 1);

  const index = new InvertedIndex();
  index.rebuild(BUILTIN_DOCUMENTS);

  const { results, suggestion } = index.search('quantm entanglment');
  assert.equal(results.length, 0);
  assert.equal(suggestion, 'quantum entanglement');
});

test('extractSnippet centers around matching query term and preserves boundaries', () => {
  const content =
    'A long introductory paragraph covering unrelated historical details before finally discussing inverted index postings lists in depth at the end.';
  const snippet = extractSnippet(content, ['postings'], 75);
  assert.ok(snippet.toLowerCase().includes('postings'));
  assert.ok(snippet.startsWith('...'));
});

test('getHighlightSegments isolates matched terms cleanly', () => {
  const segments = getHighlightSegments('TF-IDF ranking and search index', ['search', 'tf']);
  const matched = segments.filter((s) => s.match).map((s) => s.text.toLowerCase());
  assert.ok(matched.includes('search'));
  assert.ok(matched.includes('tf'));
});

test('translations cover all 5 required languages and Arabic RTL direction', () => {
  const langs = ['en', 'hi', 'es', 'fr', 'ar'] as const;
  for (const lang of langs) {
    assert.ok(TRANSLATIONS[lang], `Missing translation for ${lang}`);
    assert.ok(TRANSLATIONS[lang].searchPlaceholder.length > 0);
  }
  assert.equal(TRANSLATIONS.ar.dir, 'rtl');
  assert.equal(TRANSLATIONS.en.dir, 'ltr');
});
