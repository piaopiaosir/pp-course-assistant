const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('../script.user.js'), 'utf8');
function section(start, end) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first + start.length);
  assert.ok(first >= 0 && last > first, `${start} to ${end}`);
  return source.slice(first, last);
}
const routesSource = section('  const zhsLogicRules', '  const yktLogicRules');
const logicNames = Array.from(routesSource.matchAll(/logic: (\w+)/g), ([, name]) => name);
const context = { URL, ppHikeStudyPage: () => false };
for (const name of logicNames) context[name] = name;
const { kind, pending, rules } = vm.runInNewContext([
  section('  const ppZhsSpecialPageKind', '  const zhSpecialViews'), routesSource,
  '({ kind: ppZhsSpecialPageKind, pending: ppZhsPickPendingResource, rules: zhsLogicRules })'
].join('\n'), context);

const base = 'https://zhihuishu.com';
const resources = 'https://wenda.zhihuishu.com/stu/courseInfo/studyResource?courseId=42';
const flip = 'https://hike.zhihuishu.com/aidedteaching/sourceLearning?courseId=42';

test('special page classification uses the host and full path', () => {
  assert.equal(kind(`${base}/learnPage/123`), 'learnPageMain');
  assert.equal(kind(`${base}/aidedteaching/sourceLearning`), 'sourceLearning');
  assert.equal(kind(flip), 'sourceLearning');
  assert.equal(kind(resources), 'studyResourceList');
  assert.equal(kind('https://wenda.zhihuishu.com/stu/courseInfo/studyResourceCopy'), '');
  assert.equal(kind('https://spoofzhihuishu.com/learnPage/123'), '');
  assert.equal(kind(`${base}/learnPageCopy`), '');
});

test('resource selection ignores completed and unknown records', () => {
  const first = { title: 'first', done: false };
  const second = { title: 'second', done: false };
  assert.equal(pending([{ done: true }, {}, first, second]), first);
  assert.equal(pending([{ done: true }, {}]), null);
});

test('longest-keyword selection dispatches the new routes without shadowing existing pages', () => {
  const select = (href) => Array.from(rules).filter((rule) => href.includes(rule.keyword) && (!rule.match || rule.match(href)))
    .sort((a, b) => b.keyword.length - a.keyword.length)[0]?.logic;
  assert.equal(select(`${base}/learnPage/123`), 'useZhLearnPageMain');
  assert.equal(select(flip), 'useZhSourceLearning');
  assert.equal(select(resources), 'useZhFlipResourceList');
  assert.equal(select('https://smartcoursestudent.zhihuishu.com/learnPage/123'), 'useZhClassroomStudy');
  assert.equal(select('https://wenda.zhihuishu.com/other'), 'useZhClassroomStudy');
});
