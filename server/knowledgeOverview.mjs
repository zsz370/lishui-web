import { reviewedChunks } from '../src/data/reviewedCorpus.js';
import { getNode } from '../src/data/nodes.js';

const operations=/门票|票价|价格|收费|公交|时效|预约|班次|停留时间|捕捞节|夜游能|注意什么|确认什么|具体曲目|名称先后/;
const eligible=chunk=>chunk.status==='approved'&&chunk.scope==='node'&&['fact','legend','guidance'].includes(chunk.kind)&&!operations.test(chunk.question)&&chunk.sources.length;
const uniqueSources=chunks=>[...new Map(chunks.flatMap(chunk=>chunk.sources).map(source=>[source.url,source])).values()];
function bundle(chunks,label){return{id:'overview:'+label,kind:chunks.some(chunk=>chunk.kind==='legend')?'legend':'fact',status:'approved',scope:'node',question:label+'介绍',answer:chunks.map(chunk=>`${getNode(chunk.nodeId).name}：${chunk.answer}`).join('\n'),sources:uniqueSources(chunks),qaIds:chunks.map(chunk=>chunk.id),score:1};}

// Only prepare the model's introduction excerpt. Approved records and precise queries stay intact.
export function overviewEvidenceText(text,question='') {
  if(/票价|门票|收费|预约|开放|接驳|乘船|游船|活动|采摘|夜游|演出/.test(question))return text;
  const reminders=/票价|售票|免费|收费|预约|观光车|接驳|能否进入|当天开放|开放信息|当日公告|游船班次|实际活动和营业/;
  const substantiveBoundary=/传说|史料|地质成因|改名|固定日期|农业采收记录|不等于.*开放采摘|不能.*入园采摘/;
  return (String(text).match(/[^。！？；\n]+[。！？；]?/g)||[]).filter(sentence=>substantiveBoundary.test(sentence)||!reminders.test(sentence)).join('').trim().replace(/；$/,'。');
}

// These focused follow-ups have very little historical material. Compose the selected reviewed
// wording with observation questions instead of asking a model to invent a longer construction story.
export function reviewedFocusedExplanation(selected,profile,{previousText=''}={}) {
  if(!['canal','family'].includes(profile.focus)||!selected.length||!selected.every(item=>item.reviewed))return undefined;
  const family=profile.focus==='family';
  if(family&&previousText.includes('带孩子可以把讲解变成“先看，再猜，再说理由”。')){
    const actions=question=>/周邦彦|诗|词/.test(question)?'可以问孩子：“诗里提到了哪些景物？”让他选一个词，说说想到了什么。':/韩熙载|是谁|人物/.test(question)?'可以问孩子：“这个人和这处地方有什么联系？”让他用自己的话说明这个联系，再挑一个想继续了解的问题。':/文化|看点|石刻|寺/.test(question)?'让孩子从上面提到的看点中选一处，先描述看到什么，再比较它与自己熟悉的地方有什么不同；不要求找齐所有看点。':'把上面的建议拆成孩子能自己选择的一小段，走累就停。可以问：“这一段里，你最想再看一眼什么？”';
    return ['这次换个讲法：把人物、景物和问题连起来，让孩子自己选一条线索。',...selected.map(item=>`${item.question}\n${overviewEvidenceText(item.text)}[${item.id}]\n${actions(item.question)}`),'结束时，让孩子用一句话说说今天记住了哪条线索、为什么对它感兴趣。下一次可以围绕这条线索继续讲，不必反复把所有看点再说一遍。'].join('\n\n');
  }
  const opening=family?'带孩子可以把讲解变成“先看，再猜，再说理由”。从他们有兴趣的一个问题开始，不必一次讲完。':'接着开河这条线，可以把“怎么开河”和“为什么开河”分开看。';
  const sections=selected.map(item=>{
    const heading=family?`一起想一想：${item.question}`:/漕运|运输/.test(item.question)?'为什么要连接这条水路':'巨石与开河工程';
    return `${heading}\n${overviewEvidenceText(item.text)}[${item.id}]`;
  });
  const ending=family?'让孩子先说看到什么，再问一句“你为什么这样想？”你再结合上面的解释回应，不必急着给每个猜测打分。也可以让孩子给今天看到的景物起一个小标题，回头看照片时，再用自己的话讲讲。想听哪个问题，就从那里继续聊；累了可以停，不用把所有内容一次记住。':'看的时候，可以分别留意巨石与河道的关系、河道的走向。把“保留巨石”和“连接水路”联系起来，便能从景物认识工程与运输的背景。也可以画个简单示意图，再想想它们分别回答了哪个问题。想继续看岩色，还是聊水路的用途？';
  return [opening,...sections,ending].join('\n\n');
}

// 同一节点的资料行合并成一段，避免同一地点名反复出现；只做拼接，不改写任何字句。
function mergeNodeLines(text) {
  const merged = [];
  for (const line of String(text || '').split('\n').filter((item) => item.trim())) {
    const name = line.match(/^([^：:\n]{1,24})[：:]/)?.[1];
    const last = merged.at(-1);
    if (name && last?.name === name) last.text += line.slice(line.indexOf(name) + name.length + 1);
    else merged.push({ name, text: name ? line.slice(line.indexOf(name) + name.length + 1) : line });
  }
  return merged.map((item) => (item.name ? `${item.name}：${item.text}` : item.text)).join('\n');
}

// 事实核对两次拒绝或核对器异常时的兜底：只用已审原文拼成可读讲解。
// 开头与结尾是引导语，不含可被事实检验的断言；正文逐字取自已审资料并保留证据编号。
export function overviewRecoveryAnswer(selected, question = '', { region } = {}) {
  const sections = selected.map((item) => {
    const heading = typeof item.id === 'string' && item.id.startsWith('overview:') ? item.id.slice('overview:'.length) : item.question;
    return `${heading}\n${overviewEvidenceText(mergeNodeLines(item.originalText || item.text), question)}[${item.id}]`;
  });
  const opening = region === 'lishui' ? '溧水的资料我按主题整理如下，可以挑一个方向继续聊。' : region === 'nanjing' ? '南京的资料我按主题整理如下，可以挑一个方向继续聊。' : '先按已审资料把这处地方讲清楚。';
  return [opening, ...sections, region ? '想先从哪一处开始聊？' : '想接着聊哪一项？'].join('\n\n');
}

export function overviewChunks(profile) {
  if(!profile.overview||profile.region==='nanjing')return [];
  if(profile.nodeId){
    let rows=reviewedChunks.filter(chunk=>chunk.nodeId===profile.nodeId&&eligible(chunk));
    if(profile.focus==='canal')rows=rows.filter(chunk=>/开河|开凿|漕运|形成|天然|人工/.test(chunk.question));
    if(profile.focus==='family'&&!profile.legendRequested)rows=rows.filter(chunk=>chunk.kind!=='legend');
    if(profile.focus==='family')rows.sort((a,b)=>Number(/亲子|孩子|怎么玩|看起/.test(b.question))-Number(/亲子|孩子|怎么玩|看起/.test(a.question)));
    const node=getNode(profile.nodeId);
    // Reuse the sourced introductions already used by reviewed itinerary candidates.
    // This request-local material does not alter approved QA or the vector index.
    if(rows.length<4&&!['canal','family'].includes(profile.focus)&&node?.introduction?.length&&node.introductionSources?.length&&!/待补|待核|未确认/.test(node.introductionReviewNote||'')){
      rows.push({id:'node-introduction:'+node.id,nodeId:node.id,kind:'guidance',status:'approved',scope:'node',question:node.name+'的看点与观察线索',answer:node.introduction.join('\n\n'),sources:node.introductionSources,score:1});
    }
    return rows.slice(0,12);
  }
  if(profile.region==='lishui'){
    const groups=profile.focus==='nature'?[['山水',['n_tsq','n_wx','n_sj']],['田园',['n_fjb','n_gx','n_dp']]]:[['山水',['n_tsq','n_wx','n_sj']],['乡味',['f_szc','f_ydg']],['民俗',['c_ldl','c_tj']],['街区',['s_wxsz','s_tj']]];
    return groups.map(([label,ids])=>{
      const rows=ids.flatMap(id=>reviewedChunks.filter(chunk=>chunk.nodeId===id&&eligible(chunk)&&(profile.focus==='nature'&&id==='n_wx'?chunk.kind==='guidance'&&/怎么玩/.test(chunk.question):chunk.kind==='fact')).slice(0,2));
      return rows.length?bundle(rows,label):null;
    }).filter(Boolean);
  }
  return [];
}
