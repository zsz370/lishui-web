import { useEffect, useState } from 'react';
import { CalendarBlank } from '@phosphor-icons/react';
import { dateInputError, formatDateDraft, formatDateInput, parseDateInput } from '../services/dateInput.js';
import './DateField.css';

// Display is independent of the browser locale; stored dates stay ISO yyyy-mm-dd.
export default function DateField({ id, label, value, onChange, min, max }) {
  const [draft, setDraft] = useState(() => formatDateInput(value));
  const [touched, setTouched] = useState(false);
  useEffect(() => { setDraft(formatDateInput(value)); setTouched(false); }, [value]);

  function change(text, validate = false) {
    setDraft(text);
    const message = dateInputError(text, { min, max });
    setTouched(validate);
    const date = parseDateInput(text);
    if (date !== null && !message) onChange(date);
  }

  const message = touched || parseDateInput(draft) !== null ? dateInputError(draft, { min, max }) : '';
  return <div className="plan-field date-field">
    <label htmlFor={id}>{label}</label>
    <div className="date-field-control">
      <input id={id} type="text" inputMode="numeric" autoComplete="off"
        placeholder="yyyy/mm/dd" maxLength={10} value={draft}
        aria-invalid={Boolean(message)} aria-describedby={message ? id + '-error' : undefined}
        onChange={event => change(formatDateDraft(event.target.value))}
        onBlur={() => { change(draft, true); if (!dateInputError(draft, { min, max })) setDraft(formatDateInput(parseDateInput(draft))); }} />
      <span className="date-field-picker">
        <CalendarBlank size={20} aria-hidden="true" />
        <input type="date" value={value || ''} min={min} max={max}
          aria-label={label + '，打开日历'}
          onClick={event => { try { event.currentTarget.showPicker?.(); } catch { /* Native input remains available. */ } }}
          onInput={event => change(event.currentTarget.value, true)}
          onChange={event => change(event.target.value, true)} />
      </span>
    </div>
    {message && <p id={id + '-error'} className="date-field-error" role="alert">{message}</p>}
  </div>;
}
