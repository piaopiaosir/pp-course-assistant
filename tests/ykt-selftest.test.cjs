const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('../script.user.js'), 'utf8');
const start = source.indexOf('  const ppYktAllowedTags');
const end = source.indexOf('  const useYktCourseLogic', start);
assert.ok(start >= 0 && end > start);
const { tags, action } = vm.runInNewContext(source.slice(start, end) + `
({ tags: ppYktAllowedTags, action: ppYktResolveAnswerAction })`);

for (const mode of ['normal', 'answer', 'video', 'review']) {
  test(`self-test eligibility in ${mode} mode respects the separate switch`, () => {
    for (const selfTestEnabled of [true, false]) {
      const opts = { wantVideo: mode !== 'answer', wantAnswer: mode !== 'video', yktMode: mode, autoComment: true,
        selfTestEnabled, hasExerciseDoc: true, restudy: mode === 'review' };
      const allowed = tags(opts);
      const isEligible = selfTestEnabled && ['normal', 'answer'].includes(mode);
      assert.equal(allowed.includes('自测'), isEligible);
      assert.equal(action('自测', opts), isEligible ? 'selftest' : 'skip-selftest');
      assert.equal(allowed.includes('作业'), opts.wantAnswer);
      assert.equal(allowed.includes('视频'), opts.wantVideo);
      assert.equal(allowed.includes('讨论'), mode !== 'answer');
    }
  });
}

test('self-test without its iframe does not fall through to homework or media', () => {
  const opts = { wantAnswer: true, selfTestEnabled: true, hasExerciseDoc: false };
  assert.equal(action('自测', opts), 'missing-selftest');
  assert.equal(action('作业', opts), 'homework');
  assert.equal(action('', opts), '');
  assert.equal(action('', { ...opts, hasExerciseDoc: true }), 'homework');
  assert.equal(action('课件', { ...opts, hasExerciseDoc: true }), '');
});
