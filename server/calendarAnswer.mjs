import { calendarQuestion } from '../src/services/calendarQuestion.js';
import { validDate } from '../src/data/itinerary.js';
import { addDays } from './core.mjs';
import { host } from '../src/data/personas.js';

export function answerCalendar(question,now=new Date()) {
  const query=calendarQuestion(question);if(!query)return null;
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
  const anchor=`${parts.year}-${parts.month}-${parts.day}`;
  let content;
  if(query.kind==='year')content=`按北京时间，今年是${parts.year}年。`;
  else if(query.kind==='month')content=`按北京时间，现在是${parts.year}年${Number(parts.month)}月。`;
  else if(query.kind==='time')content=`按北京时间，现在是${parts.hour}:${parts.minute}。`;
  else {
    const date=query.date||addDays(anchor,query.offset);
    if(!validDate(date))content='这个日期不存在，请检查月份和天数。';
    else {
      const [year,month,day]=date.split('-'),weekday='日一二三四五六'[new Date(date+'T12:00:00Z').getUTCDay()];
      content=`${query.date?`${year}年${Number(month)}月${Number(day)}日`:query.subject}是${query.date?'':`${year}年${Number(month)}月${Number(day)}日，`}星期${weekday}（北京时间）。`;
    }
  }
  return{kind:'casual',speaker:host,content,source:'时间信息 · 北京时间',sources:[],links:[]};
}
