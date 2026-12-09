const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('../script.user.js'), 'utf8');
const start = source.indexOf('  const PP_CX_PLAZA_CURSOR_KEY');
const end = source.indexOf('  const ppCxPlazaCursor', start);
assert.ok(start >= 0 && end > start);
const { kind, pick, step, returnUrl } = vm.runInNewContext(source.slice(start, end) + `
({ kind: ppCxPlazaPageKind, pick: ppCxPlazaPickCourse,
   step: ppCxPlazaNextStep, returnUrl: ppCxPlazaReturnUrl })`, { URL });

const root = 'https://mooc1.chaoxing.com';
const list = `${root}/plaza/knowledge-all?page=2`;
const detail = `${root}/ztnodedetailcontroller/visitnodedetail?courseId=42`;
const finished = { key: '41', finished: true };
const unfinished = { key: '42', finished: false };
const now = 100000;
const cursor = { lastOpenedKey: '42', courseId: '42', returnListUrl: list, lastOpenedAt: now };

test('only the relevant path determines the plaza page kind', () => {
  assert.equal(kind(list), 'list');
  assert.equal(kind(`${root}/plaza/?tab=1`), 'plaza');
  assert.equal(kind(`${root}/mooc-ans/zt/portal?courseId=42`), 'portal');
  assert.equal(kind(detail), 'detail');
  assert.equal(kind(`${root}/other?from=/plaza/knowledge-all`), '');
});

test('the next unfinished course keeps its list position and is not completed by a click', () => {
  const selection = pick([finished, unfinished], null, now);
  assert.equal(selection.target, unfinished);
  assert.equal(selection.position, 2);
  assert.equal(selection.total, 2);
  assert.equal(step(selection, { hasNextPage: true, autoNextPage: true }), 'open');
  const tooSoon = pick([finished, unfinished], cursor, now + 59000);
  assert.equal(tooSoon.target, unfinished);
  assert.equal(tooSoon.pendingCount, 1);
  assert.equal(step(tooSoon, { hasNextPage: true, autoNextPage: true }), 'blocked-wait');
  assert.equal(pick([finished, unfinished], cursor, now + 60000).blockedRetry, false);
});

test('auto-page requires an actual populated and completed page', () => {
  const selected = pick([finished], null, now);
  assert.equal(step(selected, { hasNextPage: true, autoNextPage: true }), 'next-page');
  assert.equal(step(selected, { hasNextPage: true, autoNextPage: false }), 'paused');
  assert.equal(step(selected, { hasNextPage: false, autoNextPage: false }), 'done');
  assert.equal(step(pick([], null, now), { hasNextPage: true, autoNextPage: true }), 'paused');
});

test('a reading page can return only to its fresh, same-origin list with a matching course ID', () => {
  assert.equal(returnUrl(cursor, detail, now), list);
  assert.equal(returnUrl(cursor, detail.replace('42', '43'), now), '');
  assert.equal(returnUrl(cursor, detail, now + 7200000), '');
  assert.equal(returnUrl({ ...cursor, returnListUrl: list.replace('mooc1.', 'mooc2.') }, detail, now), '');
  assert.equal(returnUrl({ ...cursor, returnListUrl: `${root}/course/42` }, detail, now), '');
  assert.equal(returnUrl(cursor, `${root}/mooc-ans/zt/portal?courseid=42`, now), '');
});
