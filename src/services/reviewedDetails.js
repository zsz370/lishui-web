import { approvedQA } from '../data/presetQA.js';
import { visitorAnswer } from '../data/visitorAnswerCopy.js';

const introductory=/值得|怎么玩|看点|哪些建筑|藏品|观察哪些|有什么特别|特色|适合|认识|了解/;
const operational=/门票|票价|价格|费用|开放|预约|班次|档期|时效|会期|捕捞节|夜游|停留时间|注意什么|确认什么|具体曲目/;
const clean=text=>String(text||'').replace(/[\s\p{P}]/gu,'');
const fragments=text=>String(text||'').split(/[。！？\n]/).map(clean).filter(part=>part.length>=10);
const overlap=(a,b)=>{const left=fragments(a),right=fragments(b);return left.length&&left.filter(part=>right.some(other=>part.includes(other)||other.includes(part))).length/left.length;};

// Excerpt whole approved clauses for supplementary reading only; the primary answer stays intact.
function detailExcerpt(text) {
  const operations=/展陈|开放|预约|票价|收费|免费|班次|接驳|讲解|体验活动|营业|入园/;
  const reminder=/确认|核对|不保证|以.*为准/;
  return (String(text).match(/[^。！？；\n]+[。！？；]?/g)||[]).filter(clause=>/传说|史料|确证/.test(clause)||!(operations.test(clause)&&reminder.test(clause))).join('').trim().replace(/；$/,'。');
}

export function reviewedDetails(qa,primaryText) {
  if(!qa.nodeId||!introductory.test(qa.q)||operational.test(qa.q)||qa.displayAnswer)return [];
  const selected=[];
  for(const item of approvedQA.filter(item=>item.nodeId===qa.nodeId&&item.id!==qa.id&&['fact','legend','guidance'].includes(item.kind)&&!operational.test(item.q))){
    const content=detailExcerpt(visitorAnswer(item)),seen=[primaryText,...selected.map(section=>section.content)].join('\n');
    if(!content||clean(seen).includes(clean(content))||overlap(content,seen)>=.6)continue;
    selected.push({title:item.q,content,qaId:item.id,sources:item.sources,kind:item.kind,reviewedAt:item.reviewedAt});
    if(selected.length===3)break;
  }
  return selected;
}
