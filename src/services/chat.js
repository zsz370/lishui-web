import { queryVisitorQA } from '../data/visitorQuery.js';
import { discoveryAdvice } from './discoveryAdvice.js';
// 在线统一走服务端 SSE；离线只提供已审固定问答与明确的离线说明。
import { planChat } from '../data/chatRouting.js';
import { getPersona } from '../data/personas.js';
import { queryQA, queryPendingQA } from '../data/presetQA.js';
import { getNode } from '../data/nodes.js';
import { answerTravelService } from './travelAdvice.js';
import { apiChatStream, backendEnabled } from './api.js';
import { queryServiceQA } from '../data/foundationQA.js';
import { reviewedAnswer } from './reviewedAnswer.js';
import { queryTicketQA, ticketOnlyQuestion } from '../data/ticketReference.js';
import { enhanceGuideReply, guideFallback } from './guideSuggestions.js';
import { casualReply, conversationIntent, casualFallback } from './casualConversation.js';
import { isItineraryRecommendation, prepareRecommendation, recommendationReply } from './itineraryRecommendation.js';
import { requestHistory } from './conversationContext.js';
import { planDetailAnswer } from './planDetailAnswer.js';

export async function ask({ nodeId, question, expertId, serviceId, history, preferences, conversationState, conversationId, turnId, conversationTurns, historyMessages, signal, onProgress, onAnswer }) {
  signal?.throwIfAborted();
  question = String(question || '').trim();
  const plan = planChat({ question, nodeId, expertId, serviceId, history });
  const mentioned = plan.mentioned.length > 0;
  const node = plan.node;
  const persona = getPersona(expertId || node?.expert || '01_huaiyuanjie');
  const requested = plan.services;
  const hit = queryQA(node?.id, question);
  // 具体的已核知识问答可优先于宽泛服务词（如“水上列车是什么”）。
  // 实际求助和办理需求始终交给服务规则，不能被知识关键词抢走。
  const serviceIntent = /救命|晕倒|无法呼吸|严重受伤|火灾|遇险|落水|走失|走丢|报警|急救|emergency|怎么去|怎么走|怎么到|怎么坐|换乘|末班|停车|订房|住宿|住哪|酒店|民宿|天气|下雨|退票|退改|退款|投诉|求助|丢失|遗失|英文|英语|翻译|轮椅|无障碍|带老人|带孩子|带娃|带长辈|带婴儿|how to get|refund|lost|help|english|translate|hotel|weather/i.test(question);
  const urgent = /救命|晕倒|无法呼吸|严重受伤|火灾|遇险|落水|孩子走失|孩子走丢|报警|急救|emergency/i.test(question);
  if (urgent) return answerTravelService('support', question);
  if (backendEnabled) {
    return enhanceGuideReply(await apiChatStream({ nodeId, question, expertId,
      serviceId: mentioned ? undefined : serviceId, preferences,
      conversationState,conversationId,turnId,conversationTurns,historyMessages,
      history: requestHistory(history,{question,nodeId,serviceId,preferences}).map(({ role, content }) => ({ role, content: content.slice(0, 4000) })),
    }, { signal, onProgress, onAnswer }),node?.id,question);
  }
  if (isItineraryRecommendation({question, nodeId, serviceId, history, preferences})) return recommendationReply(prepareRecommendation({question, nodeId, serviceId, history, preferences}));
  const discovery = !plan.literalTranslation && discoveryAdvice(question, plan);
  if(discovery)return discovery;

  const ticket = !plan.literalTranslation && queryTicketQA(node?.id, question);
  if (ticket && ticketOnlyQuestion(question) && plan.knowledgeTargets.length <= 1) return reviewedAnswer(ticket, node.expert);
  const held = !plan.literalTranslation && queryPendingQA(node?.id, question);
  if (held) return {
    kind: 'unavailable', speaker: getPersona(getNode(held.nodeId).expert),
    content: '这项内容还没有可靠资料支持，我不会随意编一段。可以先看看这里的风物介绍，或选一个有资料的故事继续聊。',
    source: '资料待核，未作为事实回答',
  };
  const foundation = queryServiceQA(question);
  if (foundation) return reviewedAnswer(foundation);
  // 离线同样只答行程里的那一件事（只用已审节点数据，不依赖外部服务）。
  const detail = planDetailAnswer({ question, history });
  if (detail) return detail;
  const friendly = !plan.literalTranslation && !requested.length && plan.knowledgeTargets.length <= 1 && queryVisitorQA(node?.id, question);
  if (friendly) return reviewedAnswer(friendly, persona.id);
  const exact = hit && hit.q.replace(/[\s，。？?!！]/g, '') === question.replace(/[\s，。？?!！]/g, '');
  if (exact && !serviceIntent) return { ...reviewedAnswer(hit, persona.id), suggest: ['怎么去最方便？', '如何安排行程？'] };
  const casual=casualReply(question,history,{nodeId,serviceId});
  if(casual)return casual;
  if(conversationIntent(question,history,{nodeId,serviceId}))return casualFallback();
  if (requested.length && (!hit || serviceIntent)) {
    const replies = await Promise.all(requested.map((id) => answerTravelService(id, question, { history, preferences, node })));
    return { ...replies[0], speaker:getPersona('01_huaiyuanjie'), content:replies.map(reply=>reply.content).join('\n\n'), replies:[{...replies[0],content:replies.map(reply=>reply.content).join('\n\n')}], serviceId:requested[0] };
  }
  if (exact) return { ...reviewedAnswer(hit, persona.id), suggest: ['怎么去最方便？', '如何安排行程？'] };
  return guideFallback(question,node?.id);
}
