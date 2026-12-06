import test from 'node:test';
import assert from 'node:assert/strict';
import { conversationSummary } from '../src/services/conversationSummary.js';
import { nodes } from '../src/data/nodes.js';
import { validateChat } from '../server/chat.mjs';

const nodeId = nodes[0].id;
const state = {
  version: 1, sequence: 9, task: 'knowledge', anchor: '无想山怎么逛',
  anchors: [{ content: '无想山怎么逛', turn: 9 }],
  topicIds: [nodeId], acceptedIds: [nodeId], rejectedIds: [],
  conditions: { budget: { value: '300', turn: 8 }, companions: { value: '带老人', turn: 7 } },
  preferences: {},
};
const six = Array.from({ length: 6 }, (_, index) => ({ role: index % 2 ? 'expert' : 'user', content: `第${index}条` }));

test('摘要只由结构化状态生成，包含主题、条件与锚点', () => {
  const { text, diagnostics } = conversationSummary({ state, history: six, turns: 6, messages: 10 });
  assert.match(text, /更早对话摘要/);
  assert.match(text, new RegExp(nodes[0].name));
  assert.match(text, /预算=300/);
  assert.match(text, /带老人/);
  // 六条上限内保留了 3 轮用户消息，之前共 6 轮：按轮算被压缩 3 轮、按条算 4 条。
  assert.equal(diagnostics.droppedTurns, 3);
  assert.equal(diagnostics.droppedMessages, 4);
  assert.equal(diagnostics.since, 9);
});

test('没撞到六条上限就不算压缩，当前这轮也不计入更早对话', () => {
  const short = conversationSummary({ state, history: six, turns: 3, messages: 6 });
  assert.equal(short.diagnostics.droppedTurns, 0);
  assert.equal(short.diagnostics.droppedMessages, 0);
  const first = conversationSummary({ state, history: [], turns: 0, messages: 0 });
  assert.equal(first.diagnostics.droppedTurns, 0);
  const missing = conversationSummary({ state, history: six, turns: 6 });
  assert.equal(missing.diagnostics.droppedTurns, 0);
});

test('没有可摘要内容时不注入文本，历史条数不变', () => {
  const empty = conversationSummary({ state: { version: 1, sequence: 1 }, history: [], turns: 0, messages: 0 });
  assert.equal(empty.text, '');
  assert.equal(empty.diagnostics.droppedTurns, 0);
  const valid = validateChat({ question: '你好', history: Array.from({ length: 10 }, (_, index) => ({ role: index % 2 ? 'expert' : 'user', content: `第${index}条` })) });
  assert.equal(valid.history.length, 6);
});

test('轮次与消息数字段必须是安全整数，摘要不进入 history', () => {
  const valid = validateChat({ question: '你好', conversationTurns: 14, historyMessages: 26 });
  assert.equal(valid.conversationTurns, 14);
  assert.equal(valid.historyMessages, 26);
  assert.throws(() => validateChat({ question: '你好', conversationTurns: 'many' }));
  assert.throws(() => validateChat({ question: '你好', historyMessages: -1 }));
  const result = conversationSummary({ state, history: [], turns: 14, messages: 26 });
  assert.equal(typeof result.text, 'string');
  assert.equal(Array.isArray(result.text), false);
});
