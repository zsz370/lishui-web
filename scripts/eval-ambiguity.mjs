// 模糊问题黄金集与指标口径。
// 用法：node scripts/eval-ambiguity.mjs --update 刷新快照（scripts/eval-ambiguity.snapshot.json）。
// 快照是「改造前落点」的基线：改代码后重跑，差异就是这一轮改动的真实影响面。
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createChat, validateChat } from '../server/chat.mjs';
import { visibleAnswerText } from '../src/services/answerText.js';

export const ambiguityScenarios = () => [
  // A 宽泛评价类：现在既不匹配介绍词也不匹配宽泛推荐，是本轮要补的缺口。
  { id: 'A1', category: 'broad-evaluative', question: '溧水怎么样' },
  { id: 'A2', category: 'broad-evaluative', question: '溧水好玩吗' },
  { id: 'A3', category: 'broad-evaluative', question: '溧水值得去吗' },
  { id: 'A4', category: 'broad-evaluative', question: '溧水有什么' },
  { id: 'A5', category: 'broad-evaluative', question: '天生桥怎么样' },
  { id: 'A6', category: 'broad-evaluative', question: '无想山好玩吗' },
  { id: 'A7', category: 'broad-evaluative', question: '溧水好不好玩' },
  { id: 'A8', category: 'broad-evaluative', question: '周园好玩吗' },
  // B 缺必需条件：应该追问，且主问题只该有一项。
  { id: 'B1', category: 'missing-required', question: '想订住宿' },
  { id: 'B2', category: 'missing-required', question: '帮我安排行程' },
  { id: 'B3', category: 'missing-required', question: '查天气' },
  { id: 'B4', category: 'missing-required', question: '怎么去最方便' },
  { id: 'B5', category: 'missing-required', question: '想找住的地方' },
  { id: 'B6', category: 'missing-required', question: '推荐个酒店' },
  { id: 'B7', category: 'missing-required', question: '帮我规划一下' },
  { id: 'B8', category: 'missing-required', question: '想出去玩两天' },
  // C 指代歧义：上一轮出现多个地点后用代词追问，应该反问是哪一个。
  { id: 'C1', category: 'reference-ambiguity', question: '它门票多少钱', history: [{ role: 'user', content: '天生桥和无想山哪个好玩' }, { role: 'expert', content: '两处各有特色。' }] },
  { id: 'C2', category: 'reference-ambiguity', question: '那儿怎么去', history: [{ role: 'user', content: '天生桥和无想山哪个好玩' }, { role: 'expert', content: '两处各有特色。' }] },
  { id: 'C3', category: 'reference-ambiguity', question: '这两个哪个好玩', history: [{ role: 'user', content: '天生桥和无想山哪个好玩' }, { role: 'expert', content: '两处各有特色。' }] },
  { id: 'C4', category: 'reference-ambiguity', question: '它有什么看点', history: [{ role: 'user', content: '天生桥和无想山哪个好玩' }, { role: 'expert', content: '两处各有特色。' }] },
  { id: 'C5', category: 'reference-ambiguity', question: '那里值得去吗', history: [{ role: 'user', content: '天生桥和无想山哪个好玩' }, { role: 'expert', content: '两处各有特色。' }] },
  { id: 'C6', category: 'reference-ambiguity', question: '它们离得远吗', history: [{ role: 'user', content: '天生桥和无想山哪个好玩' }, { role: 'expert', content: '两处各有特色。' }] },
  // D 不该追问：已审原题、具体事实、闲聊，必须零追问。
  { id: 'D1', category: 'no-followup', question: '周园值得去吗？' },
  { id: 'D2', category: 'no-followup', question: '天生桥是天然的还是人工的？' },
  { id: 'D3', category: 'no-followup', question: '你好' },
  { id: 'D4', category: 'no-followup', question: '无想山有什么看点' },
  { id: 'D5', category: 'no-followup', question: '洪蓝手抓鸡是什么' },
  { id: 'D6', category: 'no-followup', question: '溧水在哪里' },
  { id: 'D7', category: 'no-followup', question: '谢谢' },
  { id: 'D8', category: 'no-followup', question: '骆山大龙是什么' },
];

const empty = { chunks: [], status: () => ({ ready: true, chunks: 0 }), retrieve: async () => [] };

// 离线夹具：零网络、毫秒级，只提供结构化生成与空检索。
export function createAmbiguityChat() {
  const parse = messages => { try { return JSON.parse(messages.at(-1)?.content || ''); } catch { return null; } };
  const providers = {
    search: async () => [],
    generate: async messages => { const data = parse(messages); return data ? JSON.stringify({ selectedIds: (data.evidence || []).slice(0, 5).map(item => item.id) }) : '你好呀，我在。'; },
    generateStream: async (messages, settings) => {
      const data = parse(messages);
      const text = data?.evidence ? data.evidence.map(item => item.text).join('\n') + (data.evidence.some(item => item.kind === 'legend') ? '\n尚无史料确证。' : '') : '你好呀，我在。';
      settings.onDelta(text);
      return text;
    },
  };
  return createChat(providers, empty);
}

const bucket = length => (length < 80 ? 'tiny' : length < 200 ? 'short' : length < 400 ? 'medium' : 'long');

// 指标全部可判定，不做人工语义评分。
export function ambiguityMetrics(reply) {
  const groups = Array.isArray(reply?.choiceGroups) ? reply.choiceGroups : [];
  return {
    kind: reply?.kind || null,
    ask: groups.length,
    asks: groups.map(group => group.id).sort(),
    primaryAsk: groups.filter(group => group.primary !== false).length,
    sources: (reply?.sources?.length || 0) > 0,
    length: bucket(visibleAnswerText(reply || {}).length),
    tasks: (reply?.operations?.trace || []).map(entry => entry.taskId).sort(),
  };
}

export async function runAmbiguity() {
  const chat = createAmbiguityChat();
  const result = {};
  for (const scenario of ambiguityScenarios()) {
    const reply = await chat(validateChat({ question: scenario.question, history: scenario.history || [] }));
    result[scenario.id] = { category: scenario.category, question: scenario.question, ...ambiguityMetrics(reply) };
  }
  return result;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = await runAmbiguity();
  if (process.argv.includes('--update')) {
    await writeFile(new URL('./eval-ambiguity.snapshot.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
    console.log('已刷新快照：scripts/eval-ambiguity.snapshot.json');
  } else {
    console.log(JSON.stringify(result, null, 2));
  }
}
