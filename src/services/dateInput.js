import { validDate } from '../data/itinerary.js';

export const formatDateInput = value => validDate(value) ? value.replaceAll('-', '/') : '';

export function formatDateDraft(text) {
  const digits = text.replaceAll(/[/\-]/g, '');
  if (!/^\d{0,8}$/.test(digits)) return text;
  return [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8)].filter(Boolean).join('/');
}

export function parseDateInput(text) {
  const value = String(text ?? '').trim().replaceAll('/', '-');
  return value === '' || validDate(value) ? value : null;
}

export function dateInputError(text, { min, max } = {}) {
  const value = parseDateInput(text);
  if (value === null) return '请按 yyyy/mm/dd 输入有效日期';
  if (!value) return '';
  if (validDate(min) && value < min) return '请选择 ' + formatDateInput(min) + ' 或之后的日期';
  if (validDate(max) && value > max) return '请选择 ' + formatDateInput(max) + ' 或之前的日期';
  return '';
}
