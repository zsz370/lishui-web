import { nodes } from '../data/nodes.js';
import { previousRecommendation } from './tripPlanningState.js';

// 局部追问：上一轮已经给过整份行程，这一轮只问其中一件事（三餐 / 某一站怎么玩）。
// 真修改（改成、换成、保留、去掉…）一律不接管，仍然走整份重排。
const revision = /改成|改为|换成|换去|改去|替换|调整|重新|重排|再排|排成|去掉|删掉|取消|不去|不想去|加上|增加|加入|保留|不变|换个|太差|不满意|别这么排/;
const meal = /早餐|早饭|早点|午餐|午饭|中午吃|晚餐|晚饭|夜宵|三餐|吃什么|吃点啥|美食|小吃|乡味|当地菜/;
const play = /怎么玩|怎么逛|玩什么|逛什么|看什么|玩多久|逛多久|要多久|好玩吗|值得去吗/;
const readIndex = value => ({ 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7 }[value] || Number(value));
const names = node => node.name.split(/[·／/]/).filter(name => name.length > 1);

export function planDetailQuestion(input) {
  const question = String(input?.question || '').trim();
  if (!question || revision.test(question)) return null;
  // 点名地点属于知识问答，不算「行程里的某一站」。
  if (nodes.some(node => names(node).some(name => question.includes(name)))) return null;
  const previous = previousRecommendation(input?.history || []);
  if (!previous.length) return null;
  const dimension = meal.test(question) ? 'meal' : play.test(question) ? 'play' : null;
  if (!dimension) return null;
  return {
    dimension, previous,
    day: readIndex(question.match(/第([1-7一二两三四五六七])天/)?.[1]),
    period: question.match(/上午|午间|下午|晚间/)?.[0],
    station: readIndex(question.match(/第([1-7一二两三四五六七])站/)?.[1]),
  };
}
