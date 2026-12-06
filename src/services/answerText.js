// 保留content原文；展示、朗读和历史都使用同一份完整文本。
export function answerDetailSections(reply) {
  return (Array.isArray(reply?.detailSections) ? reply.detailSections : []).slice(0,3)
    .filter(section => section && typeof section.title==='string' && typeof section.content==='string' && section.content.trim());
}
export function visibleAnswerText(reply) {
  return [typeof reply?.content==='string'?reply.content:'',...answerDetailSections(reply).map(section=>`${section.title}\n${section.content}`)].filter(Boolean).join('\n\n');
}
export const spokenAnswerText = reply => visibleAnswerText(reply).replace(/[ \t]*\[(?:K|W)\d+\]/g,'');
