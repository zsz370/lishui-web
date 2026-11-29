import { writeFile } from 'node:fs/promises';
import { today, addDays } from '../server/core.mjs';
import { readChatEvents } from '../src/services/chatStream.js';
import { visibleAnswerText } from '../src/services/answerText.js';
import { normalizeDialogueState, rememberDialogueQuestion, rememberDialogueAnswer } from '../src/services/dialogueState.js';
import { approvedQA } from '../src/data/presetQA.js';
import { visitorAnswer } from '../src/data/visitorAnswerCopy.js';
import { setTimeout as delay } from 'node:timers/promises';

const base=process.argv.find(x=>x.startsWith('--base='))?.slice(7)||'http://127.0.0.1:8787';
const output=process.argv.find(x=>x.startsWith('--output='))?.slice(9)||'reports/tourism-live-2026-10-13.json';
const origin=process.argv.find(x=>x.startsWith('--origin='))?.slice(9)||new URL(base).origin;
const selected=process.argv.find(x=>x.startsWith('--ids='))?.slice(6).split(',');
const cases=[
  {id:'scene-intro',category:'风景',question:'介绍一下天生桥',keywords:['天生桥','胭脂河'],min:300},
  {id:'scene-compare',category:'风景比较',question:'天生桥和无想山哪个适合带老人轻松逛？',keywords:['天生桥','无想山'],kind:['guide']},
  {id:'region',category:'地区',question:'介绍一下溧水名字的由来',keywords:['溧水'],min:100},
  {id:'food-overview',category:'美食',question:'溧水有哪些好吃的食物？',keywords:['手抓鸡','玉带糕'],min:300},
  {id:'food-preset',category:'美食原题',question:approvedQA.find(q=>q.nodeId==='f_ydg').q,preset:true},
  {id:'food-light',category:'饮食偏好',chain:'food',question:'溧水有什么好吃的？',keywords:['手抓鸡','玉带糕']},
  {id:'food-followup',category:'饮食偏好追问',chain:'food',question:'我不吃牛肉，有适合带走的点心吗？',keywords:['糕'],forbidden:['天生桥','无想山','定山糕'],kind:['guide']},
  {id:'stay-input',category:'住宿缺条件',chain:'stay',question:'溧水有没有评分高一点的品牌酒店推荐？',kind:['needs_input','stay','guide'],keywords:['入住']},
  {id:'stay-dates',category:'住宿日期承接',chain:'stay',question:`${addDays(today(),4)}入住，${addDays(today(),5)}退房，每晚600以内，想看全季或桔子`,keywords:['600',addDays(today(),4),addDays(today(),5)],kind:['agent','stay','needs_input']},
  {id:'stay-budget',category:'住宿预算修改',chain:'stay',question:'每晚预算改成400以内，其他条件不变',keywords:['400',addDays(today(),4),addDays(today(),5)],kind:['agent','stay','needs_input']},
  {id:'weather-weekend',category:'天气相对日期',question:'这周末溧水天气怎么样？',keywords:['周末'],kind:['weather']},
  {id:'route',category:'公共交通',question:'从南京南站坐公共交通去天生桥怎么走？',keywords:['南京南站','天生桥'],kind:['agent','transport','needs_input','multi','guide']},
  {id:'culture-preset',category:'非遗原题',question:'骆山大龙是几级非遗？',preset:true},
  {id:'legend-preset',category:'传说边界',question:'骆山大龙为什么是断尾的？',preset:true,keywords:['传说']},
  {id:'gift',category:'伴手礼',question:'在溧水买什么伴手礼适合送朋友？',keywords:['糕'],forbidden:['天生桥','无想山']},
  {id:'planning',category:'亲子规划',chain:'trip',question:'这周末溧水两天一夜，两个大人一个孩子，自驾，喜欢山水，不去周园，帮我安排',kind:['planning'],days:2,excluded:['n_zy']},
  {id:'planning-social',category:'规划中问候',chain:'trip',question:'谢谢你呀',kind:['casual']},
  {id:'planning-change',category:'规划多轮修改',chain:'trip',question:'改成一天，保留天生桥，少走路',kind:['planning'],days:1,excluded:['n_zy'],required:['n_tsq']},
  {id:'three-days',category:'三日游',question:'能帮我完成三日游溧水的规划吗？',kind:['planning'],days:3},
  {id:'casual',category:'日常对话',question:'今天好吗？',kind:['casual'],forbidden:['暂未找到','门票','待核']},
  {id:'translation',category:'翻译',question:'把“我想去天生桥看风景”翻译成英文',keywords:['bridge'],kind:['translation','service','guide','translated']},
  {id:'dynamic',category:'动态票价',question:'傅家边今天门票多少钱？',keywords:['票价'],forbidden:['具体结论待核']},
];
const states=new Map(),histories=new Map(),results=[];
for(const item of cases.filter(x=>!selected||selected.includes(x.id))){
  const started=Date.now(), history=histories.get(item.chain)||[], state=states.get(item.chain)||normalizeDialogueState();
  let firstProgressMs=null,firstAnswerMs=null;const events=[];
  try{
    const response=await fetch(base+'/api/chat/stream',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'User-Agent':'Lishui-Release-Verification/1.0'},body:JSON.stringify({question:item.question,history,conversationState:state}),signal:AbortSignal.timeout(95000)});
    if(!response.ok)throw Error('HTTP '+response.status);
    const result=await readChatEvents(response,event=>{firstProgressMs??=Date.now()-started;events.push({taskId:event.taskId,agentId:event.agentId,status:event.status});},event=>{if(event.type==='delta'&&event.delta||event.type==='complete')firstAnswerMs??=Date.now()-started;});
    const text=visibleAnswerText(result),qa=item.preset?approvedQA.find(q=>q.q===item.question):null;
    const checks={answered:!['unavailable'].includes(result.kind)&&!/这次讲解没能完成|这次答复暂时未能完整核对|暂未找到足够相关/.test(text),keywords:(item.keywords||[]).every(word=>text.toLowerCase().includes(word.toLowerCase())),forbidden:!(item.forbidden||[]).some(word=>text.includes(word)),kind:!item.kind||item.kind.includes(result.kind),depth:!item.min||text.length>=item.min,preset:!item.preset||Boolean(qa&&result.kind==='preset'&&result.content===visitorAnswer(qa)&&JSON.stringify(result.sources)===JSON.stringify(qa.sources)),days:!item.days||result.recommendedPlan?.days===item.days,excluded:!(item.excluded||[]).some(id=>result.recommendedPlan?.stops.some(stop=>stop.nodeId===id)),required:!item.required||item.required.every(id=>result.recommendedPlan?.stops.some(stop=>stop.nodeId===id)),speaker:result.speaker.id==='01_huaiyuanjie'};
    results.push({...item,durationMs:Date.now()-started,firstProgressMs,firstAnswerMs,checks,passed:Object.values(checks).every(Boolean),result,events,manualReview:'pending'});
    if(item.chain){states.set(item.chain,rememberDialogueAnswer(rememberDialogueQuestion(state,{question:item.question,history}),result,item.question));histories.set(item.chain,[...history,{role:'user',content:item.question},{role:'expert',content:text}].slice(-8));}
  }catch(error){results.push({...item,durationMs:Date.now()-started,firstProgressMs,firstAnswerMs,passed:false,error:error.message});}
  await writeFile(output,JSON.stringify({checkedAt:new Date().toISOString(),base,scope:'真实模型与工具、顺序SSE请求；匿名多轮复用前端状态机制。自动检查与人工审阅分开。',results},null,2));
  console.log(JSON.stringify({id:item.id,passed:results.at(-1).passed,kind:results.at(-1).result?.kind,durationMs:results.at(-1).durationMs,failedChecks:Object.entries(results.at(-1).checks||{}).filter(([,v])=>!v).map(([k])=>k),error:results.at(-1).error}));
  // Honor the existing 20 requests/minute limit; never raise limits for evaluation.
  await delay(Math.max(0,3100-(Date.now()-started)));
}
console.log(JSON.stringify({samples:results.length,passed:results.filter(x=>x.passed).length,output}));
