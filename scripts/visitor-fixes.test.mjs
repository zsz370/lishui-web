import test from 'node:test';
import assert from 'node:assert/strict';
import { createChat, validateChat } from '../server/chat.mjs';
import { today, addDays } from '../server/core.mjs';
import { nodes } from '../src/data/nodes.js';
import { approvedQA } from '../src/data/presetQA.js';
import { visitorAnswer } from '../src/data/visitorAnswerCopy.js';
import { extractTripContext } from '../src/services/chatContext.js';
import { relativeDate, weekendDates, namedDates } from '../src/services/tripConditions.js';
import { guideFallback, enhanceGuideReply } from '../src/services/guideSuggestions.js';
import { foodDiscoveryAdvice } from '../src/services/discoveryAdvice.js';
import { rememberGuideInput } from '../src/data/guideMemory.js';
import { selectWeatherDay } from '../src/services/weather.js';

const broken = async()=>{throw Error('模拟服务断开');};
const unavailable = { generate:broken, generateStream:broken, search:broken };
const noKnowledge = { retrieve:broken };
const input=(question,extra={})=>validateChat({question,...extra});

for(const question of ['溧水好吃的食物','溧水有什么好吃的','推荐溧水美食','溧水小吃有哪些','介绍一下溧水乡味','当地菜推荐','我想尝溧水美食'])test('美食推荐在模型与检索不可用时仍回答正题：'+question,async()=>{
  const reply=await createChat(unavailable,noKnowledge)(input(question,{nodeId:'n_tsq',history:[{role:'user',content:'介绍天生桥'}]}));
  assert.equal(reply.kind,'guide');assert.equal(reply.speaker.id,'01_huaiyuanjie');
  assert.doesNotMatch(reply.content,/没能完成|未找到|天生桥|无想山/);
  assert(reply.content.length>300);assert(reply.sources.length);assert(reply.suggest.length);
  assert(reply.relatedTopics.every(topic=>nodes.find(node=>node.id===topic.nodeId).cat==='美食'));
  for(const id of ['f_szc','f_nr','f_xc','f_ydg'])assert(reply.content.includes(nodes.find(node=>node.id===id).name));
});

test('美食原题保持已审正文与来源，不被集合推荐抢走',async()=>{
  for(const qa of approvedQA.filter(qa=>nodes.find(node=>node.id===qa.nodeId)?.cat==='美食')){
    const reply=await createChat(unavailable,noKnowledge)(input(qa.q));
    assert.equal(reply.kind,'preset',qa.q);assert.equal(reply.content,visitorAnswer(qa),qa.q);assert.deepEqual(reply.sources,qa.sources);
  }
  for(const question of ['洪蓝手抓鸡怎么做','美食有什么医疗功效','给我写美食作文','介绍天生桥','溧水哪家餐厅好吃','溧水素菜推荐','北京美食推荐','南京市区美食推荐','全国美食介绍'])assert.equal(foodDiscoveryAdvice(question,{mentioned:[]}),null);
  assert(foodDiscoveryAdvice('南京溧水美食推荐',{mentioned:[]}));
});

test('失败推荐按美食主题给入口，服务器已经给出的相关卡片不被前端覆盖',()=>{
  const reply=guideFallback('溧水美食怎么搭配','n_tsq');
  assert(reply.relatedTopics.length);assert(reply.relatedTopics.every(topic=>topic.nodeId.startsWith('f_')));
  const specific={kind:'unavailable',relatedTopics:[{nodeId:'f_szc',title:'洪蓝手抓鸡'}]};
  assert.deepEqual(enhanceGuideReply(specific,'n_tsq','美食推荐').relatedTopics,specific.relatedTopics);
});

for(const phrase of ['这周末','这个周末','本周末','周末'])test('北京时间工作日解析周末：'+phrase,()=>{
  assert.deepEqual(weekendDates(phrase,'2026-10-13',addDays),{start:'2026-10-17',end:'2026-10-18',label:'这周末'});
  assert.equal(relativeDate(phrase,'2026-10-13',addDays),'2026-10-17');
});
for(const phrase of ['下周末','下个周末','下一个周末'])test('下周末按下一日历周处理：'+phrase,()=>{
  assert.equal(relativeDate(phrase,'2026-10-13',addDays),'2026-10-24');
  assert.equal(weekendDates(phrase,'2026-10-13',addDays).end,'2026-10-25');
});
for(const [date,start,end] of [['2026-10-17','2026-10-17','2026-10-18'],['2026-10-18','2026-10-18','2026-10-18'],['2026-10-30','2026-10-31','2026-11-01'],['2026-12-31','2027-01-02','2027-01-03']])test('周末、跨月与跨年边界：'+date,()=>{
  const period=weekendDates('这周末',date,addDays);assert.equal(period.start,start);assert.equal(period.end,end);
});
test('具体周日与显式日期优先，不把泛指每周末变成行程日期',()=>{
  assert.equal(relativeDate('这周末周日','2026-10-13',addDays),'2026-10-18');
  assert.equal(relativeDate('下周末周日','2026-10-13',addDays),'2026-10-25');
  const ctx=extractTripContext({question:'这周末2026-10-24天气',preferences:{}},null,{today:'2026-10-13',addDays});
  assert.equal(ctx.weatherDate,'2026-10-24');assert.equal(ctx.weatherWeekend,undefined);
  for(const phrase of ['上周末','每个周末','周末一般'])assert.equal(weekendDates(phrase,'2026-10-13',addDays),undefined);
});
test('周末日期进入住宿、行程与记忆，下一轮具体星期可以修正',()=>{
  const ctx=extractTripContext({question:'这周末两天一夜溧水自驾行程',preferences:{}},null,{today:'2026-10-13',addDays});
  assert.equal(ctx.departureDate,'2026-10-17');assert.equal(ctx.returnDate,'2026-10-18');
  assert.equal(ctx.checkInDate,'2026-10-17');assert.equal(ctx.checkOutDate,'2026-10-18');
  assert.equal(ctx.weatherDateAssumed,false);
  assert.equal(namedDates('这周末出发','2026-10-13',addDays).departureDate,'2026-10-17');
  assert.equal(rememberGuideInput({},'这周末溧水天气',null,'2026-10-13').preferences.weatherDate,'2026-10-17');
  const next=extractTripContext({question:'周日呢',history:[{role:'user',content:'这周末溧水天气'}],preferences:{}},null,{today:'2026-10-13',addDays});
  assert.equal(next.weatherDate,'2026-10-18');assert.equal(next.weatherWeekend,undefined);
});
test('周末天气返回实际两日预报，覆盖不足说明已识别的具体日期',async()=>{
  const current=today();const period=weekendDates('这周末',current,addDays);
  const days=[...new Set([period.start,period.end])].map(date=>({date,text:'多云',min:15,max:22,rain:10}));
  const chat=createChat({...unavailable,weather:async()=>({location:'溧水城区',provider:'模拟天气',days})},noKnowledge);
  const reply=await chat(input('这周末溧水天气'));
  assert.equal(reply.serviceId,'weather');assert.equal(reply.kind,'weather');
  for(const day of days)assert(reply.content.includes(day.date));
  assert.doesNotMatch(reply.content,/请选择范围|哪天出行|今天预报/);
  const future=await chat(input('下周末溧水天气'));
  assert.equal(future.kind,'needs_input');assert.match(future.content,/日期已记下/);assert(future.content.includes(weekendDates('下周末',current,addDays).start));
});
test('离线天气选择与服务端相同，周日不会悄悄改查下周六',()=>{
  const data={days:[{date:'2026-10-18'},{date:'2026-10-19'}]};
  assert.equal(selectWeatherDay(data,'这周末天气').date,'2026-10-18');
  assert.equal(selectWeatherDay(data,'下周末天气'),null);
});
test('天气工具失败也说清已经识别的周末日期，不编造预报',async()=>{
  const period=weekendDates('这周末',today(),addDays);
  const reply=await createChat({...unavailable,weather:broken},noKnowledge)(input('这周末溧水天气'));
  assert.equal(reply.kind,'unavailable');assert(reply.content.includes(period.start));assert(reply.content.includes(period.end));
  assert.match(reply.content,/天气查询暂时没完成/);assert.doesNotMatch(reply.content,/℃|晴|多云|降水概率/);
});
