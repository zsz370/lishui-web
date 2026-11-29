// Only format accepted results. Never repair or release rejected model facts.
export function combinedAnswerText(parts) {
  const failures=new Set(),multiple=parts.filter(part=>part.nodeId&&['rag','preset'].includes(part.kind)).length>1;
  return parts.filter(part=>{
    if(part.kind!=='unavailable')return true;
    const text=part.content.trim();if(failures.has(text))return false;failures.add(text);return true;
  }).map(part=>multiple&&part.nodeName&&['rag','preset'].includes(part.kind)?`${part.nodeName}\n${part.content}`:part.content).join('\n\n');
}
