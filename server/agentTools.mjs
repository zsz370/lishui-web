import { AppError, safeUrl } from './core.mjs';
import { agentFailureCode } from './agentExecution.mjs';
import { nodeNames, mentionedPlaces } from '../src/services/conversationContext.js';

// 工具契约：给维护者看的入参/返回/错误说明，不改变去重、上限与缓存语义。
// errors 只列 agentFailureCode 能映射出的失败码，便于轨迹与指标对齐。
export const boundedToolMethods = ['search', 'weather', 'stays', 'places', 'route', 'translate'];
export const agentToolContracts = [
  { method: 'search', input: 'query: string', output: '[{label,url,excerpt,publishedAt?,checkedAt?}]', errors: ['upstream_failed', 'timeout', 'cancelled', 'tool_budget'] },
  { method: 'weather', input: 'location: string', output: '{provider,sourceUrl,location,fetchedAt,days:[{date,text,min,max,rain}]}', errors: ['upstream_failed', 'timeout', 'cancelled', 'tool_budget'] },
  { method: 'stays', input: '{destName,checkInDate,checkOutDate,maxPrice?,poiName?,hotelPreference?}', output: '{provider,checkedAt,query,hotels:[{name,address,price,score,url}],ratingUnavailable?}', errors: ['upstream_failed', 'timeout', 'cancelled', 'tool_budget'] },
  { method: 'places', input: 'keywords: string, city?: string', output: '{checkedAt,places:[{name,address,location,citycode,url}]}', errors: ['upstream_failed', 'timeout', 'cancelled', 'tool_budget'] },
  { method: 'route', input: 'origin, destination, mode, {originCity,destinationCity}', output: '{checkedAt,paths:[{distance,duration,steps,segments}]}', errors: ['upstream_failed', 'timeout', 'cancelled', 'tool_budget'] },
  { method: 'translate', input: 'text, to, from?', output: '{content}', errors: ['upstream_failed', 'timeout', 'cancelled', 'tool_budget'] },
];

// Read-only tools share a request-local budget and identical in-flight calls.
// No cross-request caching of prices, weather, dates or routes; errors are not cached.
export function boundedAgentTools(providers,{signal,onMetric=()=>{},maxCalls=16}={}) {
  const calls=new Map();let count=0;
  const wrap=method=>async(...args)=>{
    signal?.throwIfAborted();
    const key=method+JSON.stringify(args);
    if(calls.has(key)){onMetric({operation:'tool_budget',method,status:'reused'});return structuredClone(await calls.get(key));}
    if(count>=maxCalls)throw new AppError('TOOL_BUDGET','这轮查询次数已到上限，请分开问题继续查询。',503);
    count++;onMetric({operation:'tool_budget',method,status:'started',count});
    const work=Promise.resolve().then(()=>{signal?.throwIfAborted();return providers[method](...args);});calls.set(key,work);
    try{const value=await work;signal?.throwIfAborted();return structuredClone(value);}
    catch(error){calls.delete(key);onMetric({operation:'tool_call',method,status:'failed',reason:agentFailureCode(error)});throw error;}
  };
  return{...providers,...Object.fromEntries(boundedToolMethods.filter(method=>typeof providers[method]==='function').map(method=>[method,wrap(method)]))};
}

export function knowledgeSearchQueries(question,node,region) {
  const prefix=region==='nanjing'?'南京':'南京溧水';
  const first=`${prefix} ${node?.name||''} ${question}`.trim();
  const dimension=question.match(/票价|门票|开放时间|营业时间|班次|末班|历史|名字|名称|由来|开河|漕运|非遗|看点|特色/)?.[0];
  const second=node?`${prefix} ${node.name.split('·')[0]} ${dimension||'景区介绍'}`:`${region==='nanjing'?'南京市':'南京市溧水区'} ${String(question).replace(/请问|帮我|给我|请|详细|介绍一下/g,'').trim()}`;
  return [...new Set([first,second])].filter(Boolean).slice(0,2);
}
export function selectSearchPages(pages,node,region) {
  const names=node?nodeNames(node):[];
  const unique=new Map();
  for(const page of Array.isArray(pages)?pages:[]){
    const url=safeUrl(page?.url);if(!url||typeof page?.excerpt!=='string'||!page.excerpt.trim())continue;
    const topic=String(page.label||'')+' '+page.excerpt;
    // A result can refer to "the scenic area" without repeating its full name.
    // Reject an explicitly different node, then leave relevance to the existing evidence selector.
    if(names.length&&!names.some(name=>topic.includes(name))&&mentionedPlaces(topic).positive.length)continue;
    const key=new URL(url);key.hash='';for(const name of [...key.searchParams.keys()])if(/^utm_|^spm$/.test(name))key.searchParams.delete(name);
    if(!unique.has(key.href))unique.set(key.href,{...page,url,excerpt:page.excerpt.slice(0,3000),label:String(page.label||'参考资料').slice(0,160)});
  }
  return [...unique.values()].sort((a,b)=>Number(/\.gov\.cn\/|\.edu\.cn\//.test(b.url))-Number(/\.gov\.cn\/|\.edu\.cn\//.test(a.url))).slice(0,6);
}
