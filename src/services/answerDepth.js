import { dialogueContext, isSocialQuestion, mentionedPlaces, introductionSubject, independentIntroduction, pluralPlaceReference, isStandaloneQuestion } from './conversationContext.js';

const introduction=/介绍|简介|概况|讲讲|说说|认识一下|了解一下|有哪些看点|有什么看点|有何特色|有什么特色/;
const detail=/详细|详尽|深入|展开|多讲|多说|具体讲|再讲|继续讲|完整介绍|全面介绍|丰富一点/;
const brief=/简短|简洁|一句话|简单说|概括|短一点|精简/;
const operational=/票价|门票|价格|多少钱|档期|几点|班次|末班|开放时间|预约|天气|气温|住宿|酒店|民宿|入住|退房|怎么去|怎么走|怎么到|换乘|翻译|英文|英语|退款|救命|急救|轮椅|无障碍|卫生间|母婴室/;
const itinerary=/行程|一日游|两日游|[一二两三四五六七八九\d]+(?:日游|天|日自驾)|旅游路线|旅行路线|游玩路线|帮.*安排|预算|以内/;
const unrelated=/工作|学习|考试|健身|编程|代码|函数|闭包|作文|写作|小说|电影|音乐|注册|登录|账号|密码|你自己|介绍你|介绍一下你/;
const naming=/名字|名称|地名|得名|命名|由来|来历|为什么叫|为何叫/;
// 宽泛评价类：问的是「这个地方怎么样」，不是具体事实也不是行程。
const evaluative=/怎么样|好玩吗|值得去吗|好不好|好不好玩/;
// 地区级「溧水有什么」是宽泛提问；「有什么文化看点／名字有什么故事」是具体维度，不算宽泛。
const bareRegionWhat=/^(?:南京市?)?溧水(?:区|县)?有什么[？?。！!\s]*$/;
const evaluativeQuestion=text=>evaluative.test(text)||bareRegionWhat.test(text);
const preference=/^(?:那|我|我们|想|请|更|再|还是|可以)?(?:偏|侧重|多讲|多说|少讲|少说|关注|想看|想了解|带孩子|亲子|自然|人文|文化)/;
const questionFocus=text=>/传说/.test(text)?'culture':/开河|漕运/.test(text)?'canal':/带孩子|亲子|带娃/.test(text)?'family':/自然|山水|风景/.test(text)?'nature':/历史|文化|人文|故事/.test(text)?'culture':undefined;
function regionSubject(text){
  if(!introduction.test(text)&&!naming.test(text)&&!evaluativeQuestion(text))return undefined;
  // 评价类问法没有「介绍XX」结构，直接从原句里取地区名。
  const source=evaluativeQuestion(text)&&!introduction.test(text)&&!naming.test(text)?text:introductionSubject(text);
  const subject=source.replace(/(?:是)?怎么来(?:的)?|(?:是)?从哪里来|来源|来历|地名|为什么叫|为何叫|叫|得名|命名|怎么样|好玩吗|值得去吗|好不好玩|好不好|有什么/g,'');
  return /^(?:南京市?)?溧水(?:区|县)?$/.test(subject)?'lishui':/^南京市?$/.test(subject)?'nanjing':undefined;
}

export function answerProfile(input) {
  const question=String(input.question||''),context=dialogueContext(input);
  const observationFollowUp = context.task === 'knowledge' && context.references.length > 0 && /带孩子|带娃|亲子/.test(question) && /怎么看|看什么|观察|怎么讲/.test(question);
  const previous=(input.history||[]).filter(item=>item.role==='user'&&!isSocialQuestion(item.content)).at(-1)?.content||'';
  let rememberedNode,rememberedRegion,rememberedFocus,rememberedIntroduction=false,historySubjectChanged=false,lastIndependentSubject;
  for(const item of input.history||[]){
    if(item.role!=='user')continue;
    if(unrelated.test(item.content)||isStandaloneQuestion(item.content)||independentIntroduction(item.content)){rememberedNode=undefined;rememberedRegion=undefined;rememberedFocus=undefined;rememberedIntroduction=false;historySubjectChanged=true;lastIndependentSubject=independentIntroduction(item.content)?introductionSubject(item.content):undefined;continue;}
    const names=mentionedPlaces(item.content).positive.filter(node=>!context.excluded.includes(node.id));
    if(names.length){if(rememberedNode?.id!==names.at(-1).id)rememberedFocus=undefined;rememberedNode=names.at(-1);rememberedRegion=undefined;historySubjectChanged=false;lastIndependentSubject=undefined;}
    const region=regionSubject(item.content);
    if(region){rememberedRegion=region;rememberedNode=undefined;rememberedFocus=undefined;historySubjectChanged=false;lastIndependentSubject=undefined;}
    if(introduction.test(item.content))rememberedIntroduction=true;
    if(rememberedIntroduction&&questionFocus(item.content))rememberedFocus=questionFocus(item.content);
  }
  const isExpansion=detail.test(question)||brief.test(question)||preference.test(question)||introduction.test(question)||observationFollowUp;
  const independentSubject=isStandaloneQuestion(question)||independentIntroduction(question)&&!regionSubject(question)||(historySubjectChanged&&!context.mentioned.length&&!regionSubject(question));
  const plural=pluralPlaceReference(question)&&context.references.length>1;
  const node=independentSubject||unrelated.test(previous)&&!context.mentioned.length?undefined:context.node||(!context.correction&&isExpansion&&rememberedIntroduction&&(!context.references.length||plural)?rememberedNode:undefined);
  const region=!independentSubject&&!context.mentioned.length?(regionSubject(question)||((detail.test(question)||brief.test(question)||preference.test(question)||naming.test(question))&&!itinerary.test(previous)?rememberedRegion:undefined)):undefined;
  const limit=question.match(/(?:不超过|控制在|用)?\s*(\d{1,3})\s*字(?:以内|左右)?/);
  const concise=brief.test(question)||(limit&&Number(limit[1])<=180);
  const continued=(detail.test(question)||concise||preference.test(question)||observationFollowUp)&&(rememberedIntroduction||region)&&!itinerary.test(previous);
  const topic=(node||region)&&!context.correction&&!isSocialQuestion(question)&&!unrelated.test(question);
  const nameOrigin=Boolean(region&&naming.test(question)&&!context.mentioned.length);
  const overview=Boolean(topic&&!nameOrigin&&!operational.test(question)&&!itinerary.test(question)&&(introduction.test(question)||detail.test(question)||continued||evaluativeQuestion(question)));
  const broad=overview&&evaluativeQuestion(question)&&!introduction.test(question)&&!detail.test(question)&&!concise;
  const kind=overview?(concise?'concise':detail.test(question)?'detailed':broad?'broad':'overview'):'specific';
  const focus=questionFocus(question)||(continued&&!context.mentioned.length?rememberedFocus:undefined)||'general';
  return {kind,overview,nameOrigin,nodeId:region?undefined:node?.id,region,focus,independentSubject,followUpSubject:historySubjectChanged&&!introductionSubject(question,true)?lastIndependentSubject:undefined,legendRequested:/传说|故事/.test(question),singleSentence:/一句话/.test(question),continued:Boolean(overview&&continued),
    minChars:kind==='detailed'?700:kind==='overview'?400:kind==='broad'?200:80,
    maxChars:kind==='detailed'?1000:kind==='overview'?700:kind==='broad'?400:concise&&limit?Math.max(10,Math.min(180,Number(limit[1]))):180,
    maxTokens:kind==='detailed'?3000:kind==='overview'?2000:kind==='broad'?1200:650,timeoutMs:kind==='broad'?30000:overview&&!concise?45000:30000};
}

export function knowledgeAnswerStyle(profile) {
  if(!profile.overview)return '先回应这个具体问题，给结论和必要解释，通常80至180字，不扩写成景点大全。';
  if(profile.kind==='concise')return `用户明确要求简短，优先遵从：不超过${profile.maxChars}字，${profile.singleSentence?'只用一句话，不加标题、分段或结尾追问':'只写核心特色和必要解释，不扩展景点大全'}。不补运营提醒，涉及传说仍保留实质边界；事实只取给定证据。`;
  const limited=profile.materialChars!==undefined&&profile.materialChars<(profile.kind==='detailed'?240:100);
  const length=limited?`简短讲清核心内容，${profile.materialChars<100?200:400}字以内，不复述介绍，只展开问题指向的内容`:profile.kind==='detailed'?'目标700至1000字':'目标400至700字';
  const focus={canal:'重点展开开河方法与漕运用途，把工程观察和运输目的分开讲；不重新铺陈桥的整体简介、红岩颜色和地名传说。材料只有“火烧水激”时，不补木柴、温度、先后步骤、工人数、施工年份；运输风险没有具体原因时，不补风浪或暗礁。材料少就缩短讲解，不能借想象编出施工过程。',family:'直接给孩子观察顺序与可以问孩子的问题，不重新通讲景点或复述施工过程。只通过看和比较认识桥石、岩色与给定故事，不安排摸桥石、寻找火烧痕迹、攀爬或临水操作；没有设施证据不承诺儿童项目或接驳。',nature:'把自然景观放在重点，文化内容只作为必要背景。',culture:'把人物、历史或故事与景物联系起来，分清史实与传说。',general:'涵盖特色、文化线索、值得观察的细节和玩法选择。'}[profile.focus];
  const regionOpening = profile.nodeId ? '' : '先用一两句给出整体印象：这里是什么、适合怎么玩，再按主题展开；不要一上来就并列罗列。';
  const broadOpening = profile.kind === 'broad' ? '这是宽泛评价类问题：先用两三句给出整体印象，再给两三个可以继续聊的方向，结尾只问一项。' : '';
  return `这是导游讲解，${length}，用三至五段自然展开，每段有具体内容，可用纯文本小标题，不用Markdown标记或数字编号。${focus}${profile.continued?'用户在追问，请增加上一轮没有展开的内容，不原样重讲开场与结论。':''}把证据里的游览建议转成可执行的观察与选择，不增加新的事实；全篇观察或选择建议最多两处，且不重复同一句式（不要每段都以“去的时候可以看／可以留意／可以观察”收尾），其余段落只写事实、差异与选择。实体、材质、年代和故事细节只取证据中明确记载的内容，不自行补建筑构件、现场雕塑、体验项目或具体朝代风格的还原结论。常识联想不能变成这个地点的事实：只写“徽派建筑”的证据不能补白墙、马头墙或对称布局，只写“唐风街区”不能补木结构或唐代街市还原。观察建议以看、比较和提问为主，不自行安排触摸展品、攀爬或临水操作。篇幅是目标，证据少时讲少一些，不为凑字重复、虚构或编写无依据的背景。不要报告字数，不以审核用语开场，不堆通用免责段落。普通介绍不主动附加票价、开放、班次、接驳等运营提醒，不逐段复述材料末尾的提醒；用户确实要参加活动或采摘时，集中说明与该选择直接有关的一项条件。涉及传说时讲述处标明是传说，实质边界只在结尾保留一次。${regionOpening}${broadOpening}需要说明事实边界时，必须保留该边界、不得省略，只把表达改成一句游客能听懂的自然话，不写成审核备注，也不用“但这不能说明……”这类反复否定；不因此新增否定结论。结尾至多给一个与本次问题直接相关的继续方向；不追加与本次问题无关的主动提议（例如“我可以帮你留意公告”），不重复已知条件。`;
}

export function dynamicAnswerNotice(question,node) {
  const subject=node?.name||'这处地点';
  if(/票价|门票|价格|多少钱/.test(question))return `当前票价还需要向景区或售票平台确认。我这次没有查到${subject}可确认的当天售价，可以查看当日售票信息，再决定购买哪种票。`;
  if(/班次|末班/.test(question))return `我这次没有查到可确认的当日班次。请核对运营方的最新时刻表；告诉我出发地和目的地，我可以继续帮你查路线。`;
  return `我这次没有查到${subject}可确认的当期时间安排。请查看景区或主办方的当期公告，不把往年的记录当成这次出行安排。`;
}
