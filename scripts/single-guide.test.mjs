import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { personas, HOST_ID, getPersona } from '../src/data/personas.js';
import { nodes } from '../src/data/nodes.js';
import { topics } from '../src/data/collections.js';
import { travelServices } from '../src/data/travelServices.js';
import { agentPlans, departmentPlans, expertForTask } from '../config/agent-system.plan.js';
import { createChat, validateChat } from '../server/chat.mjs';
import { corpusHash, vectorText, readCorpus } from '../server/knowledge.mjs';
import { queryVisitorQA } from '../src/data/visitorQuery.js';
import { approvedQA } from '../src/data/presetQA.js';
import { approvedServiceQA } from '../src/data/foundationQA.js';

test('唯一角色注册，全部风物和服务由淮源姐负责，旧角色不能请求',()=>{
  assert.deepEqual(personas.map(x=>x.id),[HOST_ID]);assert.deepEqual(agentPlans.map(x=>x.id),[HOST_ID]);
  assert(nodes.every(x=>x.expert===HOST_ID));assert(travelServices.every(x=>x.expert===HOST_ID));assert(topics.every(x=>x.groups.every(g=>g.expert===HOST_ID)));
  assert.equal(getPersona('04_dalonggu'),undefined);assert.throws(()=>validateChat({question:'你好',expertId:'04_dalonggu'}));
  for(const expert of departmentPlans) assert.throws(()=>validateChat({question:'你好',expertId:expert.id}));
});

test('扩展知识统一归属、向量与事实对应、童谣未被放行',async()=>{
  const corpus={chunks:await readCorpus()};let index;try{index=JSON.parse(await readFile(new URL('../runtime.local/knowledge-index.json',import.meta.url)));}catch(error){if(error.code!=='ENOENT')throw error;}
  assert.equal(corpus.chunks.length,approvedQA.length+approvedServiceQA.length);assert(corpus.chunks.length>=100);assert(corpus.chunks.every(x=>x.expertId===HOST_ID&&x.status==='approved'&&x.sources.length));
  if(index){assert.equal(corpusHash(corpus.chunks),index.hash);assert.deepEqual(index.ids,corpus.chunks.map(x=>x.id));assert.equal(index.vectors.length,corpus.chunks.length);assert.equal(index.dimensions,1024);}
  assert(!corpus.chunks.some(x=>x.question==='来首溧水童谣？'));
});

test('发布角色素材仅含透明淮源姐，旧角色和不透明备选未混入',async()=>{
  const root=new URL('../public/assets/personas/',import.meta.url);
  async function walk(dir){const result=[];for(const e of await readdir(dir,{withFileTypes:true})){if(e.isDirectory())result.push(...await walk(new URL(e.name+'/',dir)));else result.push(e.name);}return result;}
  const files=await walk(root);assert.deepEqual(files.sort(),[`${HOST_ID}-avatar.webp`,`${HOST_ID}-dock.webp`,`${HOST_ID}-idle-sm.webp`,`${HOST_ID}-idle.webp`,`${HOST_ID}-poster.webp`,`${HOST_ID}-speaking-sm.webp`,`${HOST_ID}-speaking.webp`,'motion-manifest.json']);assert.equal(personas[0].transparent,true);
});

test('常见吃法、非遗级别与地名变体直接复用已有证据，不能按地名误答',async()=>{
  const unexpected=async()=>{throw Error('常见已核问法不应调用模型');};const chat=createChat({generate:unexpected,search:unexpected},{retrieve:unexpected});
  for(const [nodeId,question,expected]of [['f_szc','手抓鸡可以蘸什么，怎样吃方便？',/蘸料/],['f_szc','洪蓝手抓鸡属于哪一级非遗？',/市级/],['n_wx','无想山的名字有什么故事？',/传说.*尚无史料确证/]]){
    const result=await chat(validateChat({nodeId,question}));assert.equal(result.kind,'preset');assert.match(result.content,expected);assert.equal(result.speaker.id,HOST_ID);
  }
  assert.equal(queryVisitorQA('f_szc','手抓鸡怎么吃，又是哪一级非遗？'),null);
  assert.equal(queryVisitorQA('n_wx','无想山今天门票和天气怎么样？'),null);
  assert.equal(queryVisitorQA('n_fjb','傅家边有没有极光？'),null);
  assert.equal(queryVisitorQA('n_wx','周邦彦生日是哪天？'),null);
  assert.equal(queryVisitorQA('n_tsq','人工讲解多少钱？'),null);
});

test('一个导游答复合并工具结果，后台专家失败不丢失其他已查项目',async()=>{
  const chat=createChat({weather:async()=>{throw Error('offline');}},{retrieve:async()=>[]});
  const result=await chat(validateChat({question:'溧水今天天气和退票怎么处理？'}));
  assert.equal(result.replies.length,1);assert.equal(result.speaker.id,HOST_ID);assert.equal(result.collaboration.experts[0].agentId,'expert_weather');assert.deepEqual(result.collaboration.groups,[]);
  assert(result.operations.trace.every(t=>t.agentId===expertForTask(t.taskId)));assert(result.operations.trace.some(t=>t.taskId==='weather'&&t.status==='failed'));assert(result.operations.trace.some(t=>t.taskId==='support'&&t.status==='completed'));
  assert.match(result.content,/订单|退改/);assert.match(result.content,/未完成|没完成|没能完成/);
});

test('宽泛行程先完成知识库路线推荐，新天数和交通优先，不要求先指定景点',async()=>{
  const unexpected=async()=>{throw Error('宽泛行程不应先检索不相关事实');};
  const chat=createChat({generate:unexpected},{retrieve:unexpected});
  const first=await chat(validateChat({question:'只有一天，没有车，怎么安排？'}));
  assert.equal(first.kind,'planning');assert.equal(first.recommendedPlan.days,1);assert.match(first.content,/上午｜通济街/);assert.match(first.content,/午间｜海乐城/);assert.doesNotMatch(first.content,/从哪里出发|先告诉我来几天|待核|不能安排/);
  const next=await chat(validateChat({question:'改成一天，自驾出行',history:[{role:'user',content:'两天，没有车，怎么安排？'}]}));
  assert.equal(next.recommendedPlan.days,1);assert.match(next.content,/上午｜天生桥/);assert.doesNotMatch(next.content,/两天一晚|没有车的话/);
});
