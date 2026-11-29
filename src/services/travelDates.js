import {validDate} from '../data/itinerary.js';

export const beijingDate=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export const shiftDate=(date,days)=>new Date(Date.parse(date+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
export const datePhrasePattern='(?:20\\d{2}[-年/]\\d{1,2}[-月/]\\d{1,2}(?:日|号)?|\\d{1,2}月\\d{1,2}(?:日|号)|(?<![年月\\d])\\d{1,2}(?:日|号)(?!游|自驾|亲子|旅游|旅行|游玩)|明后(?:两)?天|今明(?:两)?天|大后天|明天|明日|明早|明晚|后天|今天|今日|今晚|(?:下|这|本)(?:个|一个)?周末|周末|(?:下周|本周|星期|礼拜|周)[一二三四五六日天])';

export function weekendDates(text,today,addDays=shiftDate) {
  if(!validDate(today)||!/周末/.test(text)||/上周末|上个周末|每(?:个|到)?周末|周末一般|平时周末/.test(text))return undefined;
  const current=new Date(today+'T12:00:00Z').getUTCDay();
  const saturday=addDays(today,-((current+6)%7)+5+(/下(?:个|一个)?周末|下周末/.test(text)?7:0)),sunday=addDays(saturday,1);
  return {start:saturday<today?today:saturday,end:sunday,label:/下(?:个|一个)?周末|下周末/.test(text)?'下周末':'这周末'};
}

// Keep every requested date in order; a keyword's priority must never discard another date.
export function dateMentions(text,today=beijingDate(),addDays=shiftDate) {
  const result=[];
  for(const match of String(text||'').matchAll(new RegExp(datePhrasePattern,'g'))){
    const raw=match[0],before=text.slice(0,match.index).split(/[，,。；;！？?\n]/).at(-1);
    if(/(?:不去|不选|不要|取消|不是|不考虑)\s*$/.test(before))continue;
    let date,end;
    const full=raw.match(/^(20\d{2})[-年/](\d{1,2})[-月/](\d{1,2})/),short=raw.match(/^(\d{1,2})月(\d{1,2})/);
    if(full)date=[full[1],full[2].padStart(2,'0'),full[3].padStart(2,'0')].join('-');
    else if(short)date=[today.slice(0,4),short[1].padStart(2,'0'),short[2].padStart(2,'0')].join('-');
    else if(/^\d{1,2}(?:日|号)$/.test(raw)){
      if(/(?:接下来(?:的)?|未来|今后|往后|最近|开始|起|连续)\s*$/.test(before))continue;
      const previous=result.at(-1)?.date||today,day=Number(raw.match(/\d+/)[0]),base=new Date(previous+'T12:00:00Z');
      if(Number(previous.slice(-2))>=28&&day<=3)base.setUTCMonth(base.getUTCMonth()+1,1);
      date=`${base.getUTCFullYear()}-${String(base.getUTCMonth()+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    }
    else if(/明后/.test(raw)){date=addDays(today,1);end=addDays(today,2);}
    else if(/今明/.test(raw)){date=today;end=addDays(today,1);}
    else if(/明天|明日|明早|明晚/.test(raw))date=addDays(today,1);
    else if(raw==='大后天')date=addDays(today,3);
    else if(raw==='后天')date=addDays(today,2);
    else if(/今天|今日|今晚/.test(raw))date=today;
    else if(/周末/.test(raw)){const period=weekendDates(/上周末|上个周末|每(?:个|到)?周末|周末一般|平时周末/.test(text)?text:raw,today,addDays);if(period)({start:date,end}=period);}
    else {
      const weekday=raw.match(/(?:(下|本)周|(?:周|星期|礼拜))([一二三四五六日天])/);
      if(weekday){const current=new Date(today+'T12:00:00Z').getUTCDay(),target={一:1,二:2,三:3,四:4,五:5,六:6,日:0,天:0}[weekday[2]],mondayOffset=-(current+6)%7;
        date=addDays(today,weekday[1]?mondayOffset+(weekday[1]==='下'?7:0)+(target+6)%7:(target-current+7)%7);
        const preceding=result.at(-1);if(preceding&&/周末/.test(preceding.raw)&&!text.slice(preceding.until,match.index).trim()&&[0,6].includes(target))date=target===0?preceding.end:addDays(preceding.end,-1);
      }
    }
    if(validDate(date))result.push({date,end:validDate(end)?end:date,raw,index:match.index,until:match.index+raw.length});
  }
  return result;
}

export function dateSelection(text,today=beijingDate(),addDays=shiftDate) {
  const mentions=dateMentions(text,today,addDays);if(!mentions.length)return undefined;
  const last=mentions.at(-1),gaps=mentions.slice(1).map((item,index)=>text.slice(mentions[index].until,item.index)),join=gaps.join(' ');
  const alternatives=mentions.length>1&&/还是|或者|或|选哪|不确定/.test(join);
  const connected=mentions.length>1&&gaps.every(gap=>/^[\s和与及、，,到至—~～-]+$/.test(gap)||/出发|出行|返程|返回|入住|退房/.test(gap));
  let dates,spanDays;
  if(alternatives)dates=[...new Set(mentions.map(item=>item.date))].sort();
  else if(connected){
    const edges=[...new Set(mentions.flatMap(item=>item.end!==item.date?[item.date,item.end]:[item.date]))].sort(),range=/到|至|—|~|～|出发|出行|返程|返回|入住|退房/.test(join);
    const length=Math.round((Date.parse(edges.at(-1))-Date.parse(edges[0]))/86400000)+1;
    dates=range&&length<=31?Array.from({length},(_,index)=>addDays(edges[0],index)):edges;spanDays=range?length:dates.length;
  }else if(last.end!==last.date){
    const length=Math.round((Date.parse(last.end)-Date.parse(last.date))/86400000)+1;
    dates=Array.from({length},(_,index)=>addDays(last.date,index));
  }else dates=[last.date];
  const start=dates[0],end=dates.at(-1),continuous=dates.every((date,index)=>date===addDays(start,index));
  return{start,end,dates,days:spanDays||dates.length,nights:continuous?dates.length-1:0,continuous,alternatives};
}

// Forecast duration belongs to the weather request, not to the itinerary.
export function forecastRangeCount(text) {
  const match=[...String(text||'').matchAll(/(?<![年月/\d第一二两三四五六七八九十])([一二两三四五六七八九十]{1,3}|\d{1,2})\s*(天|日)(?!气|游)/g)].filter(match=>{
    const before=String(text).slice(0,match.index);
    return!/(?:不要|不是|不查|不用)\s*$/.test(before)&&(match[2]==='天'||/^[一二两三四五六七八九十]+$/.test(match[1])||/(?:接下来(?:的)?|未来|今后|往后|最近|开始|起|连续)\s*$/.test(before));
  }).at(-1);
  if(!match)return undefined;
  const numbers={一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
  return /^\d+$/.test(match[1])?Number(match[1]):match[1].includes('十')?(numbers[match[1].split('十')[0]]||1)*10+(numbers[match[1].split('十')[1]]||0):numbers[match[1]];
}
export const freshForecastRange = text => /(?:接下来(?:的)?|未来|今后|往后|最近)\s*(?:[一二两三四五六七八九十]{1,3}|\d{1,2})\s*(?:天|日)/.test(text);
export function forecastDateSelection(text,{today=beijingDate(),addDays=shiftDate,previousStart,tripDates=[]}={}) {
  const count=forecastRangeCount(text),fresh=freshForecastRange(text);
  // A new relative horizon must not pick up dates from the old range being corrected.
  const rangeText=fresh?String(text).split(/[，,。；;！？?\n]/).findLast(part=>freshForecastRange(part)):text;
  let explicit=dateSelection(rangeText,today,addDays);
  if(fresh){
    const starting=dateMentions(text,today,addDays).findLast(item=>/^\s*(?:起|开始)/.test(String(text).slice(item.until))&&item.index>=String(text).lastIndexOf(rangeText));
    if(starting)explicit={start:starting.date};
  }
  const tripReference=/这趟|这次(?:行程|出行)|(?:刚才|之前|上面|原来|当前|这份)(?:的)?(?:行程|安排)|(?:按|看)(?:刚才)?行程|出行期间|行程(?:期间|的天气)/.test(text);
  if(count===undefined)return tripReference&&tripDates.length?{start:tripDates[0],end:tripDates.at(-1),dates:tripDates,days:tripDates.length}:undefined;
  if(count<1||count>7)return{days:count,unsupported:true};
  const start=explicit?.start||(fresh?today:tripReference&&tripDates[0]||previousStart||today);
  const dates=Array.from({length:count},(_,index)=>addDays(start,index));
  return{start,end:dates.at(-1),dates,days:count};
}

export function dateSpanDuration(text,today=beijingDate(),addDays=shiftDate) {
  const period=dateSelection(text,today,addDays);if(!period||period.alternatives||period.days<2)return undefined;
  const bare=String(text).replace(new RegExp(datePhrasePattern,'g'),'').replace(/[\s和与及、，,到至从—~～-]/g,'');
  if(bare&&!/行程|游|玩|安排|规划|计划|出行|出发|返程|返回/.test(text))return undefined;
  return{days:period.days,nights:period.nights,nightsGiven:false,dates:period.dates};
}
