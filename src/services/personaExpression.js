import { agentPersona } from '../data/agentPersona.js';

// 只整理本次执行状态，不补地点、价格、设施或演出安排。
export function planningFallback(question, results) {
  const twoDays = /两天|两日|两天一晚|2天|2日/.test(question);
  const hasMissing = results.some(result=>result.kind==='needs_input');
  const failed = results.some(result=>result.kind==='unavailable');
  return `${twoDays ? '先给你一份两天的顺序草案。\n第一天：围绕你想了解的地方看风景、读故事。\n第二天：按体力继续游览，给返程留出时间。' : '围绕你想去的地方安排，给吃饭、休息和返程留些余地。'}${/龙舞|大龙|灯会|演出|活动/.test(question)?'想看现场活动，还需要查主办方这次公布的时间。':''}${hasMissing ? '下面有还需要补充的条件，选好后我继续查询。' : ''}${failed ? '有一项查询没完成，可以用相同条件重试。' : ''}${results.some(result=>result.serviceId==='stay')?'选好入住日期，再按人数和预算比较房型。':''}`;
}

// 输出排版兜底，放在原有证据校验之后，不放行或修补被拒绝的事实。
export function planningExpression(content, question, results) {
  // 日期未补齐时使用条件草案，避免用模型的即时推断替代未取得的报价或活动公告。
  if (/两天|两日|两天一晚|2天|2日/.test(question) && results.some(result=>result.kind==='needs_input' && result.serviceId==='stay')) return planningFallback(question,results);
  if (/两天|两日|两天一晚|2天|2日/.test(question) && (!/第一天/.test(content) || !/第二天/.test(content))) return planningFallback(question,results)+'\n'+content;
  return content;
}

// 模型只收到用户明确给定的出行日期，默认天气查询日期不充当行程条件。
export const explicitConditions = ctx => ({...ctx,weatherDate:ctx.weatherDateAssumed?undefined:ctx.weatherDate,location:ctx.locationAssumed?undefined:ctx.location});

export const unknownAnswer = searchFailed => searchFailed ? '这次搜索暂时没完成，点“重试”我再帮你查。也可以补充具体地点或想了解的内容。' : agentPersona.refusals.unknown;
