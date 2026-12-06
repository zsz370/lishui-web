import { useState } from 'react';
import { customFollowUp } from '../services/followUpChoices.js';

export default function GuideChoices({ groups, pending, onChoose }) {
  return <div className="guide-choice-groups">{(Array.isArray(groups)?groups:[]).filter(group=>group&&typeof group.id==='string').map(group=><ChoiceGroup key={group.id} group={group} pending={pending} onChoose={onChoose}/>)}</div>;
}
function ChoiceGroup({group,pending,onChoose}) {
  const [value,setValue]=useState('');
  const date=group.custom?.includes('date') || group.custom==='stay-checkout';
  const choices=(Array.isArray(group.choices)?group.choices:[]).filter(choice=>choice&&typeof choice.question==='string'&&typeof choice.label==='string');
  return <fieldset className="guide-choice-group"><legend>{group.prompt}</legend><div>{choices.map(choice=><button type="button" key={choice.label} aria-disabled={pending||undefined} onClick={()=>{if(!pending)onChoose(choice);}}>{choice.label}</button>)}</div>{group.custom&&<form onSubmit={event=>{event.preventDefault();if(value&&!pending)onChoose(customFollowUp(group,value));}}><label>另填{date?'日期':'预算（元）'}<input type={date?'date':'number'} min={date?undefined:0} max={date?undefined:99999} step={date?undefined:1} required value={value} onChange={event=>setValue(event.target.value)} /></label><button type="submit" aria-disabled={pending||!value||undefined}>选用</button></form>}</fieldset>;
}
