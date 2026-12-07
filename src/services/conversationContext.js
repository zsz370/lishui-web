import { nodes, getNode } from '../data/nodes.js';
import { hasDatePhrase, dialogueTopicText } from './tripConditions.js';
import { isRecommendationMessage } from './tripPlanningState.js';
import { hotelSearchIntent, hotelPreferenceFollowUp, hotelKeywordChoice } from './stayPreferences.js';
import { visibleAnswerText } from './answerText.js';
import { calendarQuestion } from './calendarQuestion.js';
import {planningDirective} from './itineraryIntent.js';
import { planDetailQuestion } from './planDetailIntent.js';

const aliases = { f_ydg: ['玉带糕'], f_ypg: ['云片糕'], f_szc: ['手抓鸡'], c_tj: ['明觉铁画'] };
export const nodeNames = node => [...node.name.split(/[·／/]/), ...(aliases[node.id] || [])].filter(name => name.length > 1);
const social = /^(?:你好|您好|嗨|哈喽|hello|hi|hey|早安|早上好|下午好|晚上好|在吗|在不在|今天好吗|今天怎么样|你(?:今天|最近)?(?:怎么样|好吗|还好吗)|你好[，,\s]*(?:你)?(?:今天)?怎么样|谢谢|感谢|好的|收到|明白了|再见|拜拜|晚安)[呀啊呢哦啦！!，,。.?？\s]*$/i;
export const isSocialQuestion = question => social.test(String(question||'').trim());
export function placeOrdinal(question) {
  const value=String(question||'').match(/第([一二三四五六七八九十\d]+)(?:个|处|站)/)?.[1];
  if(!value)return undefined;
  const digits={一:1,二:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
  const number=/^\d+$/.test(value)?Number(value):value.includes('十')?(digits[value.split('十')[0]]||1)*10+(digits[value.split('十')[1]]||0):digits[value];
  return Number.isInteger(number)&&number>0&&number<=nodes.length?number:undefined;
}
export function introductionSubject(question,removePlaces=false) {
  let text=String(question||'').split(/[，,。]/)[0];
  if(removePlaces)for(const node of nodes)for(const name of nodeNames(node))text=text.replaceAll(name,'');
  return text.replace(/\d{1,3}\s*字(?:以内|左右)?/g,'').replace(/有哪些看点|有什么看点|有什么特色|有何特色|自然风景|旅游资源|请问|帮我|给我|可以|能否|能不能|麻烦|详细|全面|简短|简单|简洁|深入|精简|概括|一句话|展开|介绍|简介|概况|讲讲|说说|多讲|多说|少讲|少说|一下|一些|一点|想了解|了解|认识|整体|旅游|特色|历史|文化|故事|传说|人物|山水|风景|自然|人文|地区|开河|工程|漕运|名字|名称|由来|看点|亲子|带孩子|带娃|怎么看|看什么|偏|侧重|继续|当前|景点|地点|这个|这处|这里|那处|那个|那里|它|天气|气温|预报|票价|门票|价格|开放时间|营业时间|交通|路线|酒店|住宿|入住|退房|再|更|请|能|的|及|以及|和|吗|呢|吧|呀|[\s，,。！？?!]/g,'');
}
export function independentIntroduction(question) {
  if(!/介绍|简介|概况|讲讲|说说|展开/.test(question))return false;
  if(/它|这(?:两处|两站|两个|几个|俩)|那(?:两处|两个|几个)|两者/.test(question)||placeOrdinal(question))return false;
  if(mentionedPlaces(String(question).split(/[，,。]/)[0]).positive.length)return false;
  if(/这段|上面|上述|之前提到|代码|函数|程序/.test(question))return false;
  if(/(?:他|她|这位|那位|那个人|这个人|这个地方|那个地方)(?:的)?(?:故事|历史|经历|来历|名字)|(?:那条|这条)(?:河|路)/.test(question))return false;
  const subject=introductionSubject(question,true);
  return Boolean(subject&&!/^(?:南京市?)?溧水(?:区|县)?$|^南京市?$/.test(subject));
}
const separateTopic = /工作|学习|考试|健身|编程|代码|函数|闭包|作文|写作|写一句|写一段|写封|写个|写首|小说|虚构|电影|音乐|注册|登录|账号|账户|行程卡|保存|导出|退出/;
const planning = /行程|一日游|两日游|[一二两三四五六七\d]+天|游玩路线|旅游路线|旅行路线|路线推荐|怎么玩|怎么逛|(?:怎么|如何|怎样)(?:做)?安排|怎么串|串起来|一起逛|完整安排|替代.*(?:推荐|地方)|帮.*安排|安排.*游|只有一天|玩点(?:什么|啥)/;
const services = [
  ['stay', /住宿|住哪|住在|住一|住两|想住|住的地方|找住处|住处|酒店|民宿|订房|入住|退房|每晚|过夜|房价|房态/],
  ['weather', /天气|气温|下雨|预报|冷不冷|热不热|带伞/],
  ['transport', /怎么去|怎么走|怎么到|怎么坐|换乘|末班|导航|交通路线/],
  ['etiquette', /翻译|英文|英语|日语|韩语/],
  ['shopping', /伴手礼|特产|买什么/],
  ['support', /退款|退票|投诉|丢失|遗失|求助/],
];
export const contextCorrection = question => /(?:我|我们)(?:并)?(?:没|没有|未)(?:有)?(?:说|提|选|让|想|要求)|不是(?:这个|那里|这里|我的意思)|你(?:理解|记|弄|搞)错|不要(?:默认|替我|自行|围绕)|别(?:默认|替我|围绕)|不是.*(?:是|而是)|^(?:那|我|我们)?(?:不去|不想去|不考虑|去掉|删去|避开|换掉)/.test(question);
export const contextFragment = question => /^(?:分别|第[一二三四五六七八九十\d]+(?:个|处|站)|两者|都|详细|那|这|它|再|换|改|继续|还|有没有|有吗|可以吗|怎么样|好玩吗|好吃吗|远吗|方便吗|预算|日期|入住|退房|明天|后天|今天|几位|两人|两个人|[1-9一二两三四五六七八九十]+(?:人|位)|怎么|如何|为什么|多少钱|何时|什么时候|名字|名称|历史|故事|来源|非遗|能不能|要不要|我不想|不去|去掉|增加|想|带|我们|少走|轻松)/.test(question)
  || /(?:回答|方案|安排|路线).*(?:太差|差劲|不好|不满意|重复|不合理)|(?:别|不要)这么排|换个方案|重新推荐/.test(question)
  || hasDatePhrase(question) || /\d+\s*(?:以内|以下|元|块|人|位)|自然|山水|人文|亲子|出发|无车|没车|自驾|公共交通/.test(question);

export function mentionedPlaces(question) {
  const positive = [], negative = [];
  for (const node of nodes) {
    const mentions = nodeNames(node).flatMap(name => [...String(question).matchAll(new RegExp(name, 'g'))]);
    if (!mentions.length) continue;
    const last = mentions.sort((a,b)=>a.index-b.index).at(-1), before = question.slice(0, last.index).split(/[，,。；;！？!?]/).at(-1);
    const after = question.slice(last.index + last[0].length);
    const positiveException=/(?:不要|别|不能)(?:错过|漏掉|排除)|不是不(?:去|想去|喜欢)/.test(before);
    const denied = !positiveException && (/(?:不去|不想去|不想看|不想玩|不喜欢|不推荐|别推荐|别安排|不安排|不选|排除|取消|不要|不考虑|不用|别围绕|避开|去掉|删去|不是|并非|没(?:有)?(?:说|提|选|让|想|要求))[^，,。；;！？!?]{0,18}$/.test(before)
      || /^(?:就)?(?:不去|不要|不喜欢|不考虑|去掉|删去|换成|改成|替换成|换为)/.test(after));
    (denied ? negative : positive).push(node);
  }
  const position=node=>Math.min(...nodeNames(node).map(name=>question.indexOf(name)).filter(index=>index>=0));
  return { positive:positive.sort((a,b)=>position(a)-position(b)), negative };
}

// A complete new question must not inherit a travel task merely because it
// starts with “明天/怎么/为什么” or includes a number. Bare conditions and
// references such as “明天”“那怎么安排”“它为什么叫这个名字” keep context.
export function isStandaloneQuestion(question) {
  if(calendarQuestion(question))return true;
  const text=String(question||'').trim().replace(/^(?:(?:那|那么|请问|请|我想知道|我想问|想问一下|问一下|告诉我))+/,'').replace(/[？?。！!\s]+$/,'');
  const places=mentionedPlaces(text);
  if(placeOrdinal(text)||places.positive.length||places.negative.length||/溧水|南京|秦淮|开河|漕运|传说|研学|景点|景区|看点|旅游|旅行|行程|游玩|去玩|出游|游览|导览|门票|票价|档期|开放|预约|演出|非遗|酒店|住宿|民宿|入住|退房|每晚|出发|出行|返程|天气|气温|预报|交通|列车|S9|地铁|公交|班次|末班|换乘|停车|怎么去|怎么走|怎么到|怎么坐|去哪|去哪里|哪里玩|伴手礼|特产|点心|糕点|玉带糕|云片糕|手抓鸡|韩熙载|周邦彦|翻译|英文|英语/.test(text))return false;
  if(/^(?:它|他|她|这里|那里|这(?:个|些|两|几)|那(?:个|些|两|几)|两者|刚才|之前|上面|上一)/.test(text))return false;
  if(/^(?:有没有推荐|有什么推荐|推荐一下|推荐几个|还有吗|还有呢|有吗|可以吗|怎么样|好玩吗|好吃吗|远吗|方便吗|怎么(?:安排|规划|逛|玩|选|做|吃|调整)|如何(?:安排|规划|逛|玩|选|做|吃|调整))(?:呢|呀|啊|一下|更方便|更轻松|比较好)?$/.test(text))return false;
  if(/^(?:(?:预算|总预算|日期|人数|同行|我们|我|有|改成|改为|想|带|要|就|只)\s*){0,3}(?:[1-9一二两三四五六七八九十]+(?:人|位|个)?|\d+(?:元|块)?(?:以内|以下)?|今天|明天|后天|自然|山水|人文|亲子|自驾|无车|没车|公共交通)(?:[，,\s]*(?:可以|行|合适|够)(?:吗|呢)?)?$/.test(text))return false;
  return /^(?:为什么|为啥|怎么|如何|怎样|什么是|啥是|解释|计算|算一下|算算).{2,}/.test(text)
    || /是什么|是什么意思|是做什么的|怎么来的|等于|加.*多少|有多少|有哪些|有什么|怎么样|好不好|好吗|几号|星期几|周几/.test(text);
}

export function referencePlaces(input) {
  const question=String(input.question||'');
  if(!/它|那(?:里|边|个|两处|几个)|这(?:里|处|个|两处|两站|几个|俩)|两者|这两个|都(?:介绍|讲|安排|想去|想看)|刚才提到|上午那个|下午那个/.test(question)&&!placeOrdinal(question)&&!(/^(?:再|继续|更)?(?:详细)?(?:讲讲|介绍|展开|说说)/.test(question)&&input.dialogueState?.topicIds?.length))return[];
  let previous='',lastUser='';
  for(const item of input.history||[]){
    if(item.incomplete)continue;
    if(item.role==='user'){
      lastUser=item.content;
      if(!calendarQuestion(lastUser)&&(independentIntroduction(lastUser)||taskOf(lastUser)==='conversation'||mentionedPlaces(lastUser).positive.length))previous='';
    } else if(['expert','assistant'].includes(item.role)&&!isSocialQuestion(lastUser)&&!calendarQuestion(lastUser)&&mentionedPlaces(item.content).positive.length)previous=item.content;
  }
  const remembered=input.dialogueState?.task==='planning'?input.dialogueState?.candidateIds:input.dialogueState?.topicIds;
  const candidates=previous?mentionedPlaces(previous).positive:(remembered||[]).map(getNode).filter(Boolean);
  const order=placeOrdinal(question);
  if(order){const ordered=input.dialogueState?.topicIds?.length>1?input.dialogueState.topicIds.map(getNode).filter(Boolean):candidates;const node=ordered[order-1];return node?[node]:[];}
  if(!pluralPlaceReference(question)&&input.dialogueState?.focusId&&remembered?.includes(input.dialogueState.focusId))return[getNode(input.dialogueState.focusId)];
  if(candidates.length===1)return candidates;
  return candidates;
}

export const pluralPlaceReference = question => /这(?:两处|两站|两个|几个|俩)|那(?:两处|两个|几个)|两者|都(?:介绍|讲|安排|想去|想看)|分别(?:介绍|讲|说)/.test(question);
export function followUpKnowledgeQuestion(input,node) {
  const question=String(input.question||''),context=dialogueContext(input);
  if(!node||/门票|票价|开放|历史|名字|传说|看点|非遗|怎么吃|怎么做|天然|人工/.test(question))return question;
  if(!/呢|再|详细|具体|展开|它|那个/.test(question)||context.task!=='knowledge')return question;
  const previous=(input.history||[]).filter(item=>item.role==='user'&&/门票|票价|历史|名字|传说|看点|非遗|怎么吃|怎么做|天然|人工/.test(item.content)).at(-1)?.content;
  if(!previous)return question;
  let dimension=previous;
  for(const candidate of nodes)for(const name of nodeNames(candidate))dimension=dimension.replaceAll(name,'');
  return node.name+'，'+dimension.replace(/^(?:那|这个|它)/,'');
}

function taskOf(text) {
  text=dialogueTopicText(text);
  if (social.test(text.trim())) return undefined;
  if(isStandaloneQuestion(text))return 'conversation';
  if(hotelSearchIntent(text))return 'stay';
  if (separateTopic.test(text) && !/门票|住宿|酒店|天气|怎么去/.test(text)) return 'conversation';
  const service = services.find(([, pattern]) => pattern.test(text));
  if (service) return service[0];
  if(/门票|票价|历史|名字|传说|非遗|看点|天然|人工|怎么吃|怎么做/.test(text)&&!planning.test(text))return'knowledge';
  if (planning.test(text) || planningDirective.test(text) || /(?:旅游|旅行|游玩|溧水|景点).*(?:推荐|安排)|(?:推荐|安排).*(?:旅游|旅行|游玩|溧水|景点)/.test(text)) return 'planning';
  if (mentionedPlaces(text).positive.length || /旅游|旅行|游玩|景点|溧水|南京|民俗|非遗/.test(text)) return 'knowledge';
  return undefined;
}
const replacesPlace=(text,places)=>places.length===1&&nodeNames(places[0]).some(name=>new RegExp('^(?:那|再|请|我想|我要)?(?:换成|改成|改去|换去)\\s*(?:去)?'+name).test(text));

// Assistant prose can explain a choice, but never establishes a user's destination or preference.
export function dialogueContext(input) {
  const history = input.dialogueState?.sequence?[]:(input.history || []).filter(item => item.role === 'user' && !item.incomplete);
  let activeTask=input.dialogueState?.task, previous = input.dialogueState?.anchor||'', lastPlace=(activeTask==='conversation'?[]:activeTask==='knowledge'?input.dialogueState?.topicIds||[]:input.dialogueState?.acceptedIds||[]).map(getNode).filter(Boolean).at(-1);
  if(!lastPlace&&input.dialogueState?.topicIds?.length===1)lastPlace=getNode(input.dialogueState.topicIds[0]);
  const excluded = new Set(input.dialogueState?.rejectedIds||[]);
  for (const { content } of history) {
    if(calendarQuestion(content))continue;
    if(independentIntroduction(content)){activeTask=taskOf(content);previous=content;lastPlace=undefined;continue;}
    const mentions = mentionedPlaces(content);
    if(replacesPlace(content,mentions.positive)&&lastPlace&&lastPlace.id!==mentions.positive[0].id)excluded.add(lastPlace.id);
    for (const node of mentions.negative) { excluded.add(node.id); if (lastPlace?.id === node.id) lastPlace = undefined; }
    for (const node of mentions.positive) { excluded.delete(node.id); lastPlace = node; }
    if (contextCorrection(content)) continue;
    const task = taskOf(content);
    if (task === 'conversation') { activeTask = undefined; previous = ''; lastPlace = undefined; continue; }
    if (task) { activeTask = task; previous = content; }
  }
  const question = String(input.question || ''), mentions = mentionedPlaces(question);
  if(replacesPlace(question,mentions.positive)&&lastPlace&&lastPlace.id!==mentions.positive[0].id)excluded.add(lastPlace.id);
  for (const node of mentions.negative) { excluded.add(node.id); if (lastPlace?.id === node.id) lastPlace = undefined; }
  for (const node of mentions.positive) excluded.delete(node.id);
  const correction = contextCorrection(question);
  let currentTask = correction && !/酒店|住宿|天气|怎么去|行程|推荐/.test(question) ? undefined : taskOf(question);
  if(activeTask==='stay'&&hotelPreferenceFollowUp(question)&&!social.test(question.trim()))currentTask='stay';
  // A bare duration revision changes the active weather query; explicit travel requests switch tasks.
  const weatherRevision=(activeTask==='weather'||input.serviceId==='weather')&&!/行程|游|玩|旅行|旅游|安排|规划|住宿|酒店|入住|退房/.test(question)&&/^(?:(?:那|再|我想要?|我要(?:的是)?|要|只|请|帮我)?(?:改成|改为|改查|换成|换为|查|看|查询)?\s*)(?:(?:接下来(?:的)?|未来|今后|往后|最近)\s*)?(?:[一二两三四五六七八九十]{1,3}|\d{1,2})\s*(?:天|日)(?:的)?(?:[，,\s]*(?:其他(?:条件)?不变|就行|即可))?[吧。？！?!\s]*$/.test(question);
  if(weatherRevision)currentTask='weather';
  const conditionOnly = !/历史|名字|由来|为什么|是什么|是谁|看点|介绍|非遗|名录|门票|设施/.test(question)
    && (contextFragment(question) || mentions.positive.length);
  if (activeTask && currentTask === 'knowledge' && conditionOnly) currentTask = undefined;
  const independent = currentTask === 'conversation'||independentIntroduction(question)&&!currentTask;
  const continuation = !social.test(question.trim()) && !independent && Boolean(activeTask || input.serviceId || input.nodeId)
    && (weatherRevision || correction || contextFragment(question) || conditionOnly || activeTask==='stay'&&(hotelPreferenceFollowUp(question)||hotelSearchIntent(question)) || /^(?:有什么推荐|推荐一下|推荐几个|安排一下)[？?。\s]*$/.test(question));
  const task = independent ? 'conversation' : currentTask || (continuation ? activeTask || input.serviceId || 'knowledge' : undefined);
  const scoped = getNode(input.nodeId);
  const references=independent?[]:referencePlaces(input).filter(place=>!excluded.has(place.id));
  const ambiguousReference=references.length>1&&!mentions.positive.length;
  const node = mentions.positive[0] || (independent||task==='conversation'||ambiguousReference?undefined:(references.length===1?references[0]:undefined) || (continuation&&(!input.dialogueState||input.dialogueState.acceptedIds.length||task==='knowledge') ? lastPlace : undefined) || (scoped && !excluded.has(scoped.id) ? scoped : undefined));
  return { task, activeTask, previous, continuation, correction, independent, mentioned: mentions.positive, rejected: mentions.negative, excluded: [...excluded], node, references };
}

// Keep real user anchors inside the existing six-message request limit; never manufacture user history.
export function requestHistory(history, input) {
  const complete = (history || []).filter(item => !item.incomplete && ['user', 'expert', 'assistant'].includes(item.role)).map(item=>item.role!=='user'&&item.detailSections?.length?{...item,content:visibleAnswerText(item),detailSections:undefined}:item);
  // 局部追问必须能读到上一份行程原文，否则只能退回整份重排。
  if (planDetailQuestion({ ...input, history: complete })) {
    const plan = complete.findLast(isRecommendationMessage);
    if (plan) { const others = complete.filter(item => item !== plan).slice(-5); return complete.filter(item => item === plan || others.includes(item)); }
  }
  if(isStandaloneQuestion(input.question||''))return [];
  if(independentIntroduction(input.question||'')){
    const subject=introductionSubject(input.question),anchor=complete.findLast(item=>item.role==='user'&&independentIntroduction(item.content)&&introductionSubject(item.content)===subject);
    return anchor?[anchor,...complete.slice(complete.indexOf(anchor)+1).slice(-5)]:[];
  }
  const context=dialogueContext({...input,history:complete});
  const overviewFollowUp=/^(?:再|更|偏|侧重|多讲|少讲|带孩子)|详细|展开|简短/.test(input.question||'');
  const independentAnchor=complete.findLast(item=>item.role==='user'&&independentIntroduction(item.content));
  if(overviewFollowUp&&independentAnchor&&!context.mentioned.length&&!introductionSubject(input.question||'',true)){
    const tail=complete.slice(complete.indexOf(independentAnchor)+1);
    if(!tail.some(item=>item.role==='user'&&(mentionedPlaces(item.content).positive.length||/^(?:南京市?)?溧水(?:区|县)?$|^南京市?$/.test(introductionSubject(item.content)))))return [independentAnchor,...tail.slice(-5)];
  }
  const overviewAnchor=complete.findLast(item=>item.role==='user'&&/介绍|简介|概况|讲讲/.test(item.content)&&(/溧水|南京/.test(item.content)||mentionedPlaces(item.content).positive.length)&&!planning.test(item.content));
  const overviewTail=overviewAnchor?complete.slice(complete.indexOf(overviewAnchor)+1):[];
  if(overviewFollowUp&&overviewAnchor&&!overviewTail.some(item=>item.role==='user'&&(taskOf(item.content)==='conversation'||independentIntroduction(item.content)))&&!['conversation','stay','weather','transport','etiquette'].includes(context.task)&&complete.length>6){
    let socialTurn=false;
    const relevant=overviewTail.filter(item=>{if(item.role==='user')socialTurn=isSocialQuestion(item.content);return!socialTurn;});
    const lastExplanation=relevant.findLast(item=>item.role!=='user'&&mentionedPlaces(item.content).positive.length);
    return [overviewAnchor,...(lastExplanation?[lastExplanation]:[]),...relevant.filter(item=>item!==lastExplanation).slice(lastExplanation?-4:-5)].sort((a,b)=>complete.indexOf(a)-complete.indexOf(b));
  }
  if(!context.task||context.task==='conversation'){
    const followUp=/^(?:那|这|它|再|换|改|继续|把|更|短|长|自然|口语|上面|上一|刚才|别|不要|不用|不必)/;
    if(!followUp.test(input.question||''))return complete.slice(-6);
    const anchor=complete.findLast(item=>item.role==='user'&&!social.test(item.content.trim())&&!followUp.test(item.content)&&[undefined,'conversation'].includes(taskOf(item.content)));
    if(!anchor)return complete.slice(-6);
    let socialTurn=false;
    const taskTurns=complete.slice(complete.indexOf(anchor)).filter(item=>{if(item.role==='user')socialTurn=social.test(item.content.trim());return!socialTurn;});
    return[anchor,...taskTurns.filter(item=>item!==anchor).slice(-5)];
  }
  if(complete.length<=6)return complete.slice(-6);
  const users=complete.filter(item=>item.role==='user'&&!social.test(item.content.trim())),selected=new Set();
  const topic=users.findLast(item=>planning.test(item.content));
  const active=users.findLast(item=>item.content===context.previous);
  if(context.task==='stay'){
    const keep=predicate=>{const item=users.findLast(predicate);if(item&&selected.size<5)selected.add(item);};
    keep(item=>hotelKeywordChoice(item.content)!==undefined);
    keep(item=>/评分|评价/.test(item.content));
    keep(item=>/预算|每晚|房价/.test(item.content)&&!/总预算|行程预算/.test(item.content));
    keep(item=>/入住|退房|住.*(?:晚|夜)/.test(item.content)&&hasDatePhrase(item.content));
    if(active&&selected.size<5)selected.add(active);
    for(const item of [...users].reverse())if(selected.size<5)selected.add(item);
    const answer=complete.findLast(item=>item.role!=='user');if(answer&&selected.size<6)selected.add(answer);
    return complete.filter(item=>selected.has(item)).slice(-6);
  }
  if(topic)selected.add(topic);if(active)selected.add(active);
  const occasion=users.findLast(item=>/国庆/.test(item.content));
  if(occasion && selected.size<4)selected.add(occasion);
  const corrections=users.filter(item=>contextCorrection(item.content)||/不去|去掉|換成|换成|改去|换为/.test(item.content));
  for(const item of corrections.slice(-2))if(selected.size<4)selected.add(item);
  for(const item of [...users].reverse())if(selected.size<4)selected.add(item);
  const assistants=complete.filter(item=>item.role!=='user');
  const reference=(context.task==='planning'&&assistants.findLast(isRecommendationMessage)) || assistants.findLast(item=>mentionedPlaces(item.content).positive.length>0);
  if(reference)selected.add(reference);
  for(const item of [...assistants].reverse())if(selected.size<6)selected.add(item);
  return complete.filter(item=>selected.has(item)).slice(-6);
}
