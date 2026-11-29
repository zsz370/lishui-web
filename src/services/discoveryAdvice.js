import { getNode } from '../data/nodes.js';
import { host } from '../data/personas.js';
import { guideSuggestions } from './guideSuggestions.js';
import { reviewedEvidence } from './guideCollaboration.js';
import { dialogueContext } from './conversationContext.js';
export function foodPreferenceAdvice(input) {
  const question=input.question||'';
  if(!/点心|糕点|甜点/.test(question)||!/推荐|有|带走|买|选/.test(question)||/怎么做|怎样做|价格|多少钱|过敏|配料|功效|清真|素食|翻译|英文|作文|文案/.test(question))return null;
  if(/北京|上海|杭州|苏州|广州|深圳|成都|重庆|丽水|东京|南京市区|南京城区/.test(question)&&!/溧水|洪蓝/.test(question))return null;
  const context=dialogueContext(input);
  const foodContext=context.references.some(node=>node.cat==='美食')||(input.dialogueState?.topicIds||[]).some(id=>getNode(id)?.cat==='美食')||(input.history||[]).filter(item=>item.role==='user').slice(-3).some(item=>/溧水|洪蓝/.test(item.content)&&/美食|好吃|乡味|小吃|食物/.test(item.content));
  if(!foodContext&&!/溧水|洪蓝|明觉|和凤/.test(question))return null;
  // 云片糕现有出处仅支持品类，不能据此推荐当地商家或地方沿革。
  const choices=['f_ydg'].map(getNode).filter(node=>!context.excluded.includes(node.id));
  if(!choices.length)return null;
  const sources=[...new Map(choices.flatMap(node=>node.introductionSources).map(source=>[source.url,source])).values()];
  return{kind:'guide',speaker:host,content:'想带点心回家，我会先推荐这'+(choices.length===1?'一':'两')+'种溧水糕点：\n\n'+choices.map(node=>node.name+'\n'+node.introduction.slice(0,2).join('\n')).join('\n\n')+'\n\n挑选时看包装、配料和保质期，选择方便携带的规格。你更想了解哪一种？',sources,source:'已审乡味介绍',sourceUrl:sources[0]?.url,evidenceGroups:reviewedEvidence(sources),relatedTopics:choices.flatMap(node=>guideSuggestions(node.id)),suggest:choices.map(node=>guideSuggestions(node.id)[0]?.questions[0]).filter(Boolean),links:choices.map(node=>({label:node.name,url:'/nodes/'+node.id}))};
}
export function foodDiscoveryAdvice(question, plan = { mentioned: [] }) {
  if (plan.mentioned.length || /级别|依据|编号|怎么做|怎样做|如何做|保存|保质期|过敏|孕妇|功效|素食|素菜|清真|忌口|不吃|不能吃|价格|多少钱|饭店|餐厅|餐馆|店铺|店家|哪家|地址|营业|酒店|天气|交通|翻译|英文|作文|文案|小说|代码/.test(question)) return null;
  if (!/溧水|洪蓝|明觉|和凤/.test(question) && /全国|各地|南京|北京|上海|杭州|苏州|广州|深圳|成都|重庆|丽水|东京/.test(question)) return null;
  if (!/美食|好吃|吃什么|乡味|小吃|食物|当地菜/.test(question)
    || !/哪里|哪些|什么|哪儿|推荐|想吃|尝|好吃的|美食|小吃|乡味/.test(question)) return null;
  const choices = ['f_szc','f_nr','f_xc','f_ydg'].map(getNode);
  const sources = [...new Map(choices.flatMap(node => node.introductionSources).map(source => [source.url, source])).values()];
  return { kind:'guide', speaker:host,
    content:'想尝溧水的乡味，可以先从这几样里挑一两样：\n\n' + choices.map((node,index) => `${index+1}. ${node.name}\n${node.introduction[0].split('。')[0]}。${node.introduction[1] || ''}`).join('\n\n') + '\n\n想吃一顿正餐，可以先考虑手抓鸡或牛肉；想带点糕点回家，可以看看玉带糕。你更想吃正餐、小菜，还是买伴手礼？',
    sources, source:'已审乡味介绍', sourceUrl:sources[0]?.url, evidenceGroups:reviewedEvidence(sources),
    relatedTopics:choices.flatMap(node => guideSuggestions(node.id)),
    suggest:choices.slice(0,2).map(node=>guideSuggestions(node.id)[0]?.questions[0]).filter(Boolean),
    links:[...choices.map(node => ({label:node.name,url:'/nodes/'+node.id})),{label:'继续认识溧水乡味',url:'/nodes?topic=flavors'}],
  };
}
export function discoveryAdvice(question, plan) {
  const foodReply = foodDiscoveryAdvice(question, plan);
  if (foodReply) return foodReply;
  if(plan.mentioned.length||/级别|依据|编号|几级|名字|由来|怎么做|怎么吃|怎样做|如何做|天气|门票|票价|开放|预约|演出|档期|住宿|酒店|退票|翻译|英文|求助|救命|急救|走失|退款|投诉|厕所|卫生间|母婴室|交通|换乘|怎么去|怎么到|怎么走|轮椅|无障碍/.test(question)) return null;
  const general=/哪里|哪些|什么|哪儿|推荐|找|想看|想吃|尝|看看/.test(question);
  const food=general&&/美食|好吃|吃什么|乡味|特产/.test(question),scenery=general&&/景点|好玩|风景|山水/.test(question),culture=general&&/民俗|非遗|乡里故事/.test(question);
  if(Number(food)+Number(scenery)+Number(culture)!==1)return null;
  const choices=(food?['f_szc','f_nr','f_ydg']:scenery?['n_tsq','n_wx','n_sj']:['c_ldl','c_tj','c_xsm']).map(getNode);
  const lead=food?'想尝乡味，可以先从这三样认识：':scenery?'想看山水，可以先挑一种喜欢的风景：':'想了解乡里故事，可以从这三项开始：';
  const notes=food?['按口味手撕鸡肉，搭配店家蘸料。','认识洪蓝的本地乡味。','看看当地的传统糕点制作技艺。']:scenery?['沿河谷认识胭脂河的开河故事。','在山林间慢步，了解无想寺与地方掌故。','欣赏开阔湖景，具体效果取决于水位和天气。']:['从龙舞、传统形制和流传故事认识乡情。','了解以铁为材料的锻制与画面构图。','认识使用马形道具的传统舞蹈。'];
  const sources=[...new Map(choices.flatMap(node=>node.introductionSources).map(source=>[source.url,source])).values()];
  return {kind:'guide',speaker:host,content:lead+'\n'+choices.map((node,i)=>`${node.name}：${notes[i]}`).join('\n')+'\n你对哪一项更感兴趣？可以继续问，也可以先打开风物名片。',sources,source:'风物资料与游览建议',sourceUrl:sources[0]?.url,links:choices.map(node=>({label:node.name,url:'/nodes/'+node.id}))};
}
