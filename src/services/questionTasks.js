import {calendarQuestion} from './calendarQuestion.js';
import {isStandaloneQuestion,isSocialQuestion} from './conversationContext.js';
import {questionClauses} from './questionClauses.js';
import {planningDirective} from './itineraryIntent.js';
function requestClause(text) {
  if(isSocialQuestion(text))return true;
  const plain=text.replace(/^(?:另外|还有|以及|并且|同时|首先|接下来|随后|之后|最后|最终|再|先|然后|接着|也|顺便|请|帮我|麻烦|能不能|能否)+/,'');
  if(/^(?:不要|别|不用|不需要|不想|避开|排除)/.test(plain))return false;
  // Explicit questions do not need a keyword from the routing vocabulary.
  if(/[？?]$/.test(plain))return true;
  if(calendarQuestion(plain)||isSocialQuestion(plain)||isStandaloneQuestion(plain))return true;
  return planningDirective.test(plain)||/^(?:(?:我)?想(?:知道|了解|问(?:一下)?|查)|告诉我|看看|介绍|讲讲|说说|详细介绍|查(?:一下)?|查询|搜索|搜一下|搜搜|推荐|安排|规划|翻译|比较|对比|解释|计算).{2,}/.test(plain)
    || /是什么|为什么|为何|怎么(?:去|走|到|坐|吃|做|玩|逛|安排|选)|如何|怎样|有哪些|有什么|有没有|值不值得|值得去吗|多少钱|怎么样|什么时候|何时|几点|是否|哪家|哪儿|哪里|好玩吗|好吃吗|(?:酒店|住宿|民宿|景点|美食|餐厅|伴手礼).*推荐|(?:名字|名称|地名).*(?:由来|来历|来源)|是天然.*(?:人工|吗)|(?:是|有|能|可以).+吗[？?。.!]*$/.test(plain)
    || /好吃的(?:食物|东西|美食)|(?:美食|乡味|小吃|当地菜)推荐/.test(plain)
    || /^(?:它的)?(?:门票|票价|开放时间|营业时间|天气(?:预报)?|交通路线|住宿推荐|美食推荐)(?:呢|[？?。.]*)$/.test(plain);
}
export function questionTasks(question) {
  const text=String(question||'').trim();
  if(calendarQuestion(text)||isSocialQuestion(text))return null; // A greeting or one calendar calculation stays one question.
  if(/(?:翻译|translate)\s*[:：]/i.test(text))return null; // Unquoted translation prose is not a task list.
  const pieces=[];
  for(const clause of questionClauses(text,{keepQuestionMarks:true})){
    const previous=pieces.at(-1);
    // “明天几号？星期几？” asks two facts about the same day.
    if(previous&&calendarQuestion(previous)&&calendarQuestion(clause)&&calendarQuestion(previous+'，'+clause))pieces[pieces.length-1]=previous+'，'+clause;
    else pieces.push(clause);
  }
  const requests=pieces.filter(requestClause);
  if(requests.length<2)return null;
  const conditions=pieces.filter(piece=>!requestClause(piece));
  return requests.map(question=>({question,label:question,conditions}));
}
