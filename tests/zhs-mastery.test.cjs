const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('../script.user.js'), 'utf8');
const start = source.indexOf('  const PP_ZHS_MASTERY_KEY');
const end = source.indexOf('  const ppZhsMasteryLoadState', start);
assert.ok(start >= 0 && end > start);
const { parse, course, role, prune, pick, begin, matches, complete, limits } = vm.runInNewContext(source.slice(start, end) + `
({ parse: ppZhsMasteryParsePercent, course: ppZhsMasteryCourseKey, role: ppZhsMasteryPageRole,
   prune: ppZhsMasteryPruneState, pick: ppZhsMasteryPickTarget, begin: ppZhsMasteryBeginTask,
   matches: ppZhsMasteryMatchesActive, complete: ppZhsMasteryCompleteTask, limits: PP_ZHS_MASTERY_LIMITS })`, { URL });

const origin = 'https://smartcoursestudent.zhihuishu.com';
const learn = `${origin}/learnPage/course-a/point-1/class-a`;
const history = `${origin}/masteryHistory/course-a/point-1`;
const result = `${origin}/point/course-a/point-1`;
const item = { id: 'point-1', title: '知识点', mastery: 79 };
const now = 2 * limits.recordTtlMs;
const scope = course(learn);

function pendingResult(state) {
  return { ...state, activeTask: { ...state.activeTask, phase: 'result' } };
}

test('mastery percentages accept real bounded numbers, including zero', () => {
  assert.equal(parse(' 79.5 % '), 79.5);
  assert.equal(parse(0), 0);
  assert.equal(parse('100'), 100);
  for (const input of ['', null, false, '未知 1%', '101%', 'Infinity', '-1']) assert.equal(parse(input), null);
});

test('classifies only the known mastery hosts and scopes course paths', () => {
  assert.equal(role(learn), 'learn');
  assert.equal(role(history), 'history');
  assert.equal(role(result), 'result');
  assert.equal(role('https://studywisdomh5.zhihuishu.com/study/mastery'), 'mastery');
  assert.equal(role('https://fake.zhihuishu.com/point/course-a/point-1'), '');
  assert.equal(course(learn), course(result));
  assert.notEqual(course(learn), course(result.replace('course-a', 'course-b')));
});

test('picks only known mastery below the threshold and expires records and tasks independently', () => {
  const items = [{ id: 'x', mastery: 80 }, { id: 'y', mastery: null }, item];
  assert.equal(pick(items, {}, scope, now).next, item);
  const state = begin({}, item, learn, scope, now);
  assert.ok(prune(state, now + limits.taskTimeoutMs - 1).activeTask);
  assert.equal(prune(state, now + limits.taskTimeoutMs).activeTask, null);
  assert.equal(Object.keys(prune(state, now + limits.recordTtlMs - 1).records).length, 1);
  assert.equal(Object.keys(prune(state, now + limits.recordTtlMs).records).length, 0);
});

test('the fourth try is capped for the same course and point only', () => {
  let state = {};
  for (let attempt = 0; attempt < 3; attempt++) {
    state = begin(state, item, learn, scope, now + attempt);
    state = complete(pendingResult(state), result, 60, now + attempt).state;
  }
  const selected = pick([item], state, scope, now + 3);
  assert.equal(selected.next, null);
  assert.equal(selected.capped[0], item);
  assert.equal(pick([item], state, scope.replace('course-a', 'course-b'), now + 3).next, item);
});

test('only a matching course, point and phase can settle a result', () => {
  const state = begin({}, item, learn, scope, now);
  assert.equal(matches(state, history, now), true);
  assert.equal(matches(state, result, now), false);
  const active = pendingResult(state);
  for (const href of [history, result.replace('course-a', 'course-b'), result.replace('point-1', 'point-2'), `${origin}/point/course-a`]) {
    assert.equal(complete(active, href, 80, now).matched, false);
  }
  assert.equal(complete(active, result, '等待', now).matched, false);
  const done = complete(active, result, '80%', now);
  assert.equal(done.matched, true);
  assert.equal(done.returnUrl, learn);
  assert.equal(done.title, item.title);
  assert.equal(done.state.activeTask, null);
  assert.equal(pick([item], done.state, scope, now).next, null);
});
