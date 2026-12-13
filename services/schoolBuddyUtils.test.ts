import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCHOOL_QUICK_ACTIONS,
  isGreetingOnly,
  buildSchoolHistory,
  sanitizeCirculars,
  validateSchoolBuddyRequest,
  mapAppLanguageToCode,
  shouldFallbackToDirectAppsScript,
} from './schoolBuddyUtils';
import { Message } from '../types';

test('isGreetingOnly detects English and Tamil greetings without matching real questions', () => {
  assert.equal(isGreetingOnly('Hi!'), true);
  assert.equal(isGreetingOnly('hello'), true);
  assert.equal(isGreetingOnly('Good Morning'), true);
  assert.equal(isGreetingOnly('வணக்கம்!'), true);
  assert.equal(isGreetingOnly('What is today news?'), false);
  assert.equal(isGreetingOnly('Hi, show me exam circular'), false);
});

test('buildSchoolHistory keeps only the last 4 school user messages and excludes model replies or study chats', () => {
  const messages: Message[] = [
    { role: 'user', content: 'Solve x^2 = 4', source: 'study' },
    { role: 'model', content: 'x = 2 or -2', source: 'study' },
    { role: 'user', content: 'Q1', source: 'school' },
    { role: 'model', content: 'A1', source: 'school' },
    { role: 'user', content: 'Q2', source: 'school' },
    { role: 'user', content: 'Q3', source: 'school' },
    { role: 'user', content: 'Q4', source: 'school' },
    { role: 'user', content: 'Q5', source: 'school' },
  ];

  assert.deepEqual(buildSchoolHistory(messages), [
    { role: 'user', content: 'Q2' },
    { role: 'user', content: 'Q3' },
    { role: 'user', content: 'Q4' },
    { role: 'user', content: 'Q5' },
  ]);
});

test('sanitizeCirculars allows valid https/http links and blocks unsafe schemes and duplicates', () => {
  const input = [
    { name: 'Half Yearly Exam.pdf', url: 'https://drive.google.com/file/d/123/view' },
    { name: 'Duplicate Link', url: 'https://drive.google.com/file/d/123/view' },
    { name: 'Malicious', url: 'javascript:alert(1)' },
    { name: 'Data URI', url: 'data:text/html,<script>alert(1)</script>' },
    { name: 'Broken', url: 'not-a-url' },
    { name: 'Valid HTTP', url: 'http://example.com/circular.pdf' },
  ];

  assert.deepEqual(sanitizeCirculars(input), [
    { name: 'Half Yearly Exam.pdf', url: 'https://drive.google.com/file/d/123/view' },
    { name: 'Valid HTTP', url: 'http://example.com/circular.pdf' },
  ]);
});

test('validateSchoolBuddyRequest validates question, language, and caps user history', () => {
  assert.deepEqual(validateSchoolBuddyRequest({ question: '   ' }), {
    error: 'Please enter a question.',
  });

  const valid = validateSchoolBuddyRequest({
    question: 'List all recent circulars',
    lang: 'ta',
    history: [
      { role: 'assistant', content: 'should be ignored' },
      { role: 'user', content: 'today news' },
    ],
  });

  assert.deepEqual(valid, {
    question: 'List all recent circulars',
    lang: 'ta',
    history: [{ role: 'user', content: 'today news' }],
  });
});

test('bilingual quick actions include both news and schedule categories', () => {
  assert.equal(mapAppLanguageToCode('English'), 'en');
  assert.equal(mapAppLanguageToCode('Tamil'), 'ta');
  assert.ok(SCHOOL_QUICK_ACTIONS.some((a) => a.category === 'news'));
  assert.ok(SCHOOL_QUICK_ACTIONS.some((a) => a.category === 'schedule'));
  for (const action of SCHOOL_QUICK_ACTIONS) {
    assert.ok(action.labelEn && action.labelTa && action.queryEn && action.queryTa);
  }
});

test('shouldFallbackToDirectAppsScript triggers on 404/405 or HTML responses from static hosts', () => {
  assert.equal(shouldFallbackToDirectAppsScript(404, 'text/html'), true);
  assert.equal(shouldFallbackToDirectAppsScript(405, 'text/plain'), true);
  assert.equal(shouldFallbackToDirectAppsScript(200, 'text/html; charset=utf-8'), true);
  assert.equal(shouldFallbackToDirectAppsScript(200, 'application/json; charset=utf-8'), false);
  assert.equal(shouldFallbackToDirectAppsScript(502, 'application/json'), false);
});
