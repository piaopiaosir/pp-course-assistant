const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('../script.user.js'), 'utf8');
const first = source.indexOf('  const ppStuActiveDetectLayout');
const last = source.indexOf('  const useStuActiveLogic', first);
assert.ok(first >= 0 && last > first);
const { layout, extract, answered } = vm.runInNewContext(source.slice(first, last) + `
({ layout: ppStuActiveDetectLayout, extract: ppStuActiveExtractMobileQuestion, answered: ppStuActiveIsAnswered })`);

const types = { 单选题: '0', 多选题: '1', 填空题: '2', 判断题: '3' };
const ref = 'https://mooc1.chaoxing.com/page/active/answerQuestion2';
const text = (textContent) => ({ textContent });
function question({ title = '3. 题干', optionTexts = [], label, className, desktop = false, selected = false, fields = [] } = {}) {
  const choices = optionTexts.map(text);
  const inputs = fields.map((value) => ({ value }));
  const optionRow = { classList: { contains: (name) => selected && name === 'active' } };
  return {
    choices, inputs,
    matches: (selector) => selector === '.question-item',
    classList: { contains: (name) => name === className },
    querySelector(selector) {
      if (selector === '.question-name .html-content-box') return title ? text(title) : null;
      if (selector === '.grey-text') return label ? text(label) : null;
      if (selector === '.option-result') return choices[0] || inputs[0] || null;
      if (selector === '.option-list li, .option-fill-list, .short-answer-textarea') return desktop ? optionRow : null;
      if (selector === '.option-result.active, .option-result input:checked') return selected ? choices[0] : null;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '.option-result') return choices;
      if (selector === '.option-list li') return desktop ? [optionRow] : [];
      if (selector.startsWith('.option-result textarea')) return inputs;
      return [];
    }
  };
}

test('desktop markers win even with a nested mobile-style title', () => {
  const desktop = question({ desktop: true, optionTexts: ['A'] });
  const mobile = question({ optionTexts: ['A'] });
  assert.equal(layout(desktop), 'desktop');
  assert.equal(layout(mobile), 'mobile');
  assert.equal(layout({ querySelectorAll: () => [desktop, mobile] }), 'mobile');
  assert.equal(layout(question()), 'desktop');
});

test('mobile parsing recognizes single, multiple and judgment questions with live option nodes', () => {
  const single = question({ label: '[单选题]', optionTexts: ['甲', '乙'] });
  const one = extract(single, types, ref);
  assert.equal(one.title, '题干');
  assert.equal(one.type, '0');
  assert.equal(one.refer, ref);
  assert.equal(one.optionsList[1].el, single.choices[1]);
  assert.deepEqual(Array.from(one.optionsText), ['甲', '乙']);
  const multiple = question({ className: 'multiple-choice', optionTexts: ['同名', '同名'] });
  assert.equal(extract(multiple, types, ref).type, '1');
  assert.equal(extract(multiple, types, ref).optionsList.length, 2);
  assert.equal(extract(question({ optionTexts: ['正确', '错误'] }), types, ref).type, '3');
});

test('skips unknown or incomplete mobile questions instead of guessing the kind', () => {
  assert.equal(extract(question({ optionTexts: ['甲', '乙'] }), types, ref), null);
  assert.equal(extract(question({ className: 'single-choice' }), types, ref), null);
  assert.equal(extract(question({ title: '', optionTexts: ['正确', '错误'] }), types, ref), null);
});

test('answered detection respects the layout and requires all fill values', () => {
  assert.equal(answered({ element: question({ desktop: true, selected: true }) }), true);
  assert.equal(answered({ element: question({ desktop: true }) }), false);
  assert.equal(answered(extract(question({ optionTexts: ['正确', '错误'], selected: true }), types, ref)), true);
  const blanks = question({ fields: ['已有答案', '  '] });
  const fill = extract(blanks, types, ref);
  assert.equal(fill.type, '2');
  assert.equal(answered(fill), false);
  blanks.inputs[1].value = '第二个答案';
  assert.equal(answered(fill), true);
});
