import test from 'node:test';
import assert from 'node:assert/strict';
import { dateInputError, formatDateDraft, formatDateInput, parseDateInput } from '../src/services/dateInput.js';

test('手机数字键盘输入自动补斜杠，仍可逐字删除与校验无效日期', () => {
  for (const [input, display] of [['2','2'],['2026','2026'],['20261','2026/1'],['2026101','2026/10/1'],['20261018','2026/10/18'],['2026/10/','2026/10'],['2026-10-18','2026/10/18'],['','']]) {
    assert.equal(formatDateDraft(input), display);
  }
  assert.equal(parseDateInput(formatDateDraft('20260231')), null);
  assert.equal(formatDateDraft('not-a-date'), 'not-a-date');
});

test('日期显示固定为 yyyy/mm/dd，保存仍为 ISO 日期', () => {
  assert.equal(formatDateInput('2026-10-12'), '2026/10/12');
  assert.equal(parseDateInput('2026/10/12'), '2026-10-12');
  assert.equal(parseDateInput('2026-10-12'), '2026-10-12');
  assert.equal(formatDateInput(''), '');
  assert.equal(parseDateInput(''), '');
});

test('日期输入校验真实日历，不接受错格式、溢出与不完整日期', () => {
  for (const text of ['2026/02/29', '2026/02/31', '2026/13/01', '2026/10/1', '12/10/2026', '2026/10/', '你好']) {
    assert.equal(parseDateInput(text), null, text);
    assert(dateInputError(text), text);
  }
  assert.equal(parseDateInput('2028/02/29'), '2028-02-29');
  assert.equal(parseDateInput(' 2026/10/12 '), '2026-10-12');
});

test('返程不得早于出行，站点日期继续遵守行程日期区间', () => {
  const bounds = { min: '2026-10-12', max: '2026-10-14' };
  for (const text of ['2026/10/12', '2026/10/13', '2026/10/14', '']) assert.equal(dateInputError(text, bounds), '');
  assert.match(dateInputError('2026/10/11', bounds), /2026\/10\/12/);
  assert.match(dateInputError('2026/10/15', bounds), /2026\/10\/14/);
  assert.equal(dateInputError('2026/10/12', { min: 'not-a-date' }), '');
});
