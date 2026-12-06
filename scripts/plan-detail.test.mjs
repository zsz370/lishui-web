import test from 'node:test';
import assert from 'node:assert/strict';
import { getNode } from '../src/data/nodes.js';
import { planDetailQuestion } from '../src/services/planDetailIntent.js';
import { isItineraryRecommendation } from '../src/services/itineraryRecommendation.js';
import { requestHistory } from '../src/services/conversationContext.js';
import { createChat, validateChat } from '../server/chat.mjs';

const name = id => getNode(id).name;
const plan = [
  '溧水3天2夜',
  '按你刚补充的条件重新排。',
  `第1天 · 上午｜${name('n_tsq')}`, '把石桥、两侧岩壁与河谷连起来看。',
  `第1天 · 午间｜就近午餐 · ${name('f_szc')}`, '在游览点周边选餐厅。',
  `第1天 · 下午｜${name('s_wxsz')}`, '沿街巷慢步。',
  `第2天 · 上午｜${name('n_djs')}`, '从展品了解国防知识。',
  `第2天 · 午间｜就近午餐 · ${name('f_nr')}`, '在游览点周边选餐厅。',
  `第2天 · 下午｜${name('n_dp')}`, '在允许到达的岸边看湖。',
  '路线串联',
  `第1天：${name('n_tsq')} → ${name('s_wxsz')}`,
].join('\n');
const history = [{ role: 'user', content: '三天两夜 两大一小 吃喝为主 顺带风景 帮我安排' }, { role: 'expert', content: plan }];
const ask = question => ({ question, history });

test('局部追问只认三餐与某一站怎么玩，真修改与点名地点不接管', () => {
  const meal = planDetailQuestion(ask('早餐午餐晚餐分别推荐什么'));
  assert.equal(meal.dimension, 'meal');
  assert(meal.previous.some(item => item.role === 'meal'));
  const play = planDetailQuestion(ask('第2天上午那站怎么玩'));
  assert.equal(play.dimension, 'play');
  assert.equal(play.day, 2);
  assert.equal(play.period, '上午');
  for (const question of ['改成两天一夜', '第2天下午换成东屏湖', '想轻松一点，带两位老人', '那怎么安排？', '无想山有什么看点', '按刚才条件找住宿']) {
    assert.equal(planDetailQuestion(ask(question)), null, question);
  }
  assert.equal(planDetailQuestion({ question: '早餐午餐晚餐分别推荐什么', history: [] }), null);
});

test('局部追问不再触发整份行程重排，真正的修改仍然重排', () => {
  assert.equal(isItineraryRecommendation(ask('早餐午餐晚餐分别推荐什么')), false);
  assert.equal(isItineraryRecommendation(ask('第2天上午那站怎么玩')), false);
  for (const question of ['改成两天一夜', '第2天下午换成东屏湖', '想轻松一点，带两位老人', '那怎么安排？']) {
    assert.ok(isItineraryRecommendation(ask(question)), question);
  }
});

test('三餐追问只答三餐，不调用模型检索，也不重出行程', async () => {
  const unexpected = async () => { throw Error('局部追问不应调用模型或检索'); };
  const reply = await createChat({ generate: unexpected, search: unexpected }, { retrieve: unexpected })(validateChat(ask('早餐午餐晚餐分别推荐什么')));
  assert.equal(reply.kind, 'guide');
  assert.equal(reply.recommendedPlan, undefined);
  assert.equal(reply.choiceGroups, undefined);
  assert.match(reply.content, /行程不用动/);
  assert.match(reply.content, new RegExp(name('f_szc')));
  assert.match(reply.content, /早餐和晚餐我这边没有可核的本地资料/);
  assert.doesNotMatch(reply.content, /路线串联|第1天 · 上午｜|按本次查询调整|接驳偏长|请选择目的地/);
  assert(reply.sources.length > 0);
  assert.equal(reply.suggest.length, 2);
});

test('某一站怎么玩只讲那一站', async () => {
  const unexpected = async () => { throw Error('局部追问不应调用模型或检索'); };
  const reply = await createChat({ generate: unexpected, search: unexpected }, { retrieve: unexpected })(validateChat(ask('第2天上午那站怎么玩')));
  assert.equal(reply.kind, 'guide');
  assert.match(reply.content, /行程不用动/);
  assert.match(reply.content, new RegExp(name('n_djs')));
  assert.doesNotMatch(reply.content, /路线串联|接驳偏长/);
});

test('局部追问之后仍能按修改重排整份行程', async () => {
  const reply = await createChat({}, { retrieve: async () => [] })(validateChat({
    question: '改成两天一夜',
    history: [...history, { role: 'user', content: '早餐午餐晚餐分别推荐什么' }, { role: 'expert', content: '行程不用动，三餐按这份安排说：…' }],
  }));
  assert.equal(reply.kind, 'planning');
  assert(reply.recommendedPlan);
  assert.doesNotMatch(reply.content, /行程不用动/);
});

test('行程原文被挤出窗口时，局部追问仍能读到上一份行程', () => {
  const long = [...history, ...Array.from({ length: 8 }, (_, index) => ({ role: index % 2 ? 'expert' : 'user', content: `闲聊${index}` }))];
  const kept = requestHistory(long, { question: '第2天上午那站怎么玩' });
  assert(kept.length <= 6);
  assert(kept.some(item => item.content === plan));
});
