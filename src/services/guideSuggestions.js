import { approvedQA } from '../data/presetQA.js';
import { getNode, mainNodes, nodes } from '../data/nodes.js';
import { host } from '../data/personas.js';
import { agentPersona } from '../data/agentPersona.js';

export function guideSuggestions(nodeId, question = '') {
  const node = getNode(nodeId);
  const food = /美食|好吃|吃什么|乡味|食物|小吃|糕|手抓鸡|牛肉/.test(question);
  const topics = food && node?.cat !== '美食' ? nodes.filter(item => ['f_szc','f_nr','f_ydg'].includes(item.id)) : node ? [node] : mainNodes.slice(0,3);
  return topics.map(topic => ({
    nodeId:topic.id, title:topic.name, url:'/nodes/'+topic.id,
    questions:approvedQA.filter(qa=>qa.nodeId===topic.id).slice(0,node ? 3 : 1).map(qa=>qa.q),
  })).filter(topic=>topic.questions.length);
}
export function enhanceGuideReply(reply, nodeId, question = '') {
  if (!['fallback','unavailable'].includes(reply.kind)) return reply;
  return { ...reply, relatedTopics:reply.relatedTopics?.length ? reply.relatedTopics : guideSuggestions(nodeId, question) };
}
export function guideFallback(question, nodeId) {
  return enhanceGuideReply({kind:'fallback',speaker:host,content:agentPersona.refusals.unknown,source:null},nodeId,question);
}
