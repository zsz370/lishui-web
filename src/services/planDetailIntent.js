import { nodes } from '../data/nodes.js';
import { previousRecommendation } from './tripPlanningState.js';

// 局部追问：上一轮已经给过整份行程，这一轮只问其中一件事（三餐 / 某一站怎么玩）。
// 真修改（改成、换成、保留、去掉…）一律不接管，仍然走整份重排。
const revision = /改成|改为|换成|换去|改去|替换|调整|重新|重排|再排|排成|去掉|删掉|取消|不去|不想去|加上|增加|加入|保留|不变|换个|太差|不满意|别这么排/;
const meal = /早餐|早饭|早点|午餐|午饭|中饭|中午吃|晚餐|晚饭|夜宵|三餐/;
// 宽泛的吃词：只有明确指向行程里的某一站或某一时段才按「那一餐」回答。
const food = /吃什么|吃点啥|美食|小吃|乡味|当地菜/;
const play = /怎么玩|怎么逛|玩什么|逛什么|看什么|玩多久|逛多久|要多久|好玩吗|值得去吗/;
// 「这里／那站／第2天上午」这类指代才说明是在问行程里的某一站。
const referent = /这里|那站|这一站|这一处|那处|这站|第[1-7一二两三四五六七](?:天|站)|上午|午间|下午|晚间/;
// 明确的行程请求锚点：命中时仍按整份行程处理。
const anchor = /溧水|旅游|游玩|去玩|出游|旅行|游览|一日游|两日游|多日游|只有一天|没有车|无车|行程|路线|安排|规划|[一二两三四五六七\d]+(?:天|日)/;
const readIndex = value => ({ 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7 }[value] || Number(value));
const names = node => node.name.split(/[·／/]/).filter(name => name.length > 1);
const namedNodes = question => nodes.filter(node => names(node).some(name => question.includes(name)));

export function planDetailQuestion(input) {
  const question = String(input?.question || '').trim();
  if (!question || revision.test(question)) return null;
  const previous = previousRecommendation(input?.history || []);
  if (!previous.length) return null;
  const planIds = new Set(previous.map(item => item.nodeId));
  const named = namedNodes(question);
  // 点名行程外地点仍是知识问答；点名行程内地点才按「那一站」回答。
  if (named.some(node => !planIds.has(node.id))) return null;
  const scoped = referent.test(question) || named.length > 0;
  const dimension = meal.test(question) || (scoped && food.test(question)) ? 'meal' : play.test(question) && scoped ? 'play' : null;
  if (!dimension) return null;
  return {
    dimension, previous,
    nodeId: named.length === 1 ? named[0].id : undefined,
    day: readIndex(question.match(/第([1-7一二两三四五六七])天/)?.[1]),
    period: question.match(/上午|午间|下午|晚间/)?.[0],
    station: readIndex(question.match(/第([1-7一二两三四五六七])站/)?.[1]),
  };
}

// 宽泛的「怎么玩／看什么／吃什么」既没有指代也没有行程锚点：不是局部追问，也不该整份重排。
export function broadVisitQuestion(input) {
  const question = String(input?.question || '').trim();
  if (!question || revision.test(question)) return false;
  if (!(meal.test(question) || play.test(question) || food.test(question))) return false;
  if (referent.test(question) || anchor.test(question) || namedNodes(question).length) return false;
  return input?.serviceId !== 'planning';
}
