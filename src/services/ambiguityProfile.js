import { answerProfile } from './answerDepth.js';
import { dialogueContext, mentionedPlaces, pluralPlaceReference } from './conversationContext.js';
import { host } from '../data/personas.js';

// 模糊问题判定：只做判定与澄清回复，不含事实与提示词。
// 三档：overview（该给概述）/ clarify（该反问是哪一处）/ direct（该直接答）。
// 指代歧义：上一轮提到多处、这一轮只用单数代词追问时，先问是哪一处，不要替用户挑一个。
// 只收不会指向「这个回答／这个方案」的地点代词；复数指代是比较或距离问题，不反问。
const pronoun = /^(?:它|这儿|那儿|那里|这站|那站|这处|那处)(?:的)?/;
const pluralPronoun = /^(?:它们|这两个|这两处|这两站|那两处|那两个|两者)/;
const singularReference = /^(?:它|这儿|那儿|那里|这站|那站|这处|那处)(?:的)?/;

// 没有会话状态时，上一轮用户自己提到的地点就是代词能指向的范围。
function recentPlaces(input) {
  if (input?.dialogueState) return [];
  const messages = (input?.history || []).filter(item => item?.role === 'user' && !item.incomplete);
  for (const item of [...messages].reverse()) {
    const places = mentionedPlaces(String(item.content || '')).positive;
    if (places.length) return places;
  }
  return [];
}

function resolveReferences(input) {
  const { references } = dialogueContext(input);
  return references.length >= 2 ? references : recentPlaces(input);
}

export function ambiguityProfile(input) {
  const question = String(input?.question || '').trim();
  const profile = answerProfile(input);
  const mode = profile.kind === 'broad' ? 'overview' : 'direct';
  if (!question || !pronoun.test(question) || pluralPronoun.test(question)) return { mode, referenceAmbiguity: false };
  if (mentionedPlaces(question).positive.length || pluralPlaceReference(question)) return { mode, referenceAmbiguity: false };
  const references = resolveReferences(input);
  if (references.length < 2) return { mode, referenceAmbiguity: false };
  const cleaned = question.replace(singularReference, '');
  return {
    mode: 'clarify',
    referenceAmbiguity: true,
    referenceReply: {
      kind: 'needs_input', speaker: host, content: '你想了解哪一处？选一站，我接着回答。', sources: [], links: [],
      choiceGroups: [{ id: 'reference-place', prompt: '选择刚才提到的地点', choices: references.map(node => ({ label: node.name, question: node.name + '，' + cleaned })) }],
    },
  };
}
