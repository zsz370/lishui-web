// Complete calendar questions are independent queries, not travel date inputs.
import {questionClauses} from './questionClauses.js';
const relativeDays='今天|现在|明天|后天|昨天|前天|大后天';
const dateQuestions='几号|多少号|几月几日|几月几号|什么日期|哪一天|哪天';
const weekdayQuestions='星期几|周几|礼拜几';
const calendarFact=`(?:的)?(?:日期)?(?:是|为)?(${dateQuestions}|${weekdayQuestions})`;
const relativeCalendar=new RegExp(`^(${relativeDays})?${calendarFact}(?:(?:[，,、;；?？]|和|以及|还有|并且|及|又|同时)*(${relativeDays})?${calendarFact})?$`);
export function calendarQuestion(question) {
  const text=String(question||'').trim().replace(/\s/g,'').replace(/^(?:(?:请问|请告诉我|告诉我|我想知道|想问一下|问一下|那|那么))+/,'').replace(/[？?。.!！,，;；]+$/,'').replace(/[呢呀啊]$/,'');
  const offsets={今天:0,现在:0,明天:1,后天:2,昨天:-1,前天:-2,大后天:3};
  const relative=text.match(relativeCalendar);
  if(relative){
    const subject=relative[1]||relative[3]||'今天';
    if(relative[1]&&relative[3]&&offsets[relative[1]]!==offsets[relative[3]])return null;
    return{offset:offsets[subject],subject,kind:[relative[2],relative[4]].filter(Boolean).every(fact=>/星期|周几|礼拜/.test(fact))?'weekday':'date'};
  }
  const explicit=text.match(/^(20\d{2})[年/\-](\d{1,2})[月/\-](\d{1,2})日?(?:是)?(?:星期几|周几|礼拜几)$/);
  if(explicit)return{date:[explicit[1],explicit[2].padStart(2,'0'),explicit[3].padStart(2,'0')].join('-'),kind:'weekday'};
  if(/^(?:现在|今天|今年)?(?:是)?(?:哪一年|几几年|什么年份|哪年)$/.test(text))return{kind:'year'};
  if(/^(?:现在|今天)?(?:是)?几月$/.test(text))return{kind:'month'};
  if(/^(?:现在|今天)?(?:北京(?:时间)?)?(?:是)?(?:几点|几点钟|什么时间)$/.test(text))return{kind:'time'};
  return null;
}

// Asking which day it is does not say when the visitor will travel.
export function travelQuestionText(question) {
  return questionClauses(question).filter(clause=>!calendarQuestion(clause)).join('，');
}
