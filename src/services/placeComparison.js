import {host} from '../data/personas.js';
import {reviewedEvidence} from './guideCollaboration.js';

export const placeComparisonIntent = (question, places) => places.length > 1 && /哪个|哪处|哪一个|更适合|怎么选|选哪|比较|对比/.test(question) && !/门票|票价|天气|酒店|怎么去|怎么走|班次/.test(question);

// Compare sourced, approved page material directly; no facility or terrain inference.
export function comparePlaces(places,question) {
 const family=/孩子|亲子|带娃/.test(question),senior=/老人|长辈|银发/.test(question);
 const sources=[...new Map(places.flatMap(node=>node.introductionSources).map(source=>[source.url,source])).values()];
 const opening=family?'带孩子时，先按他们感兴趣的看点来选，少选几类重点看。':senior?'带长辈时，我建议先选一处，把看点、休息和返程排松一些。':'这几处各有侧重，可以先按最感兴趣的看点来选。';
 const sections=places.map(node=>node.name+'\n'+node.introduction.join('\n\n')).join('\n\n');
 const cultural=places.find(node=>/收藏|石雕|木雕|家具|建筑/.test(node.introduction[0]));
 const outdoors=places.find(node=>/河谷|河道|山林|湖|田园/.test(node.introduction[0]));
 const options=family&&cultural&&outdoors&&cultural!==outdoors?`如果孩子喜欢观察建筑和藏品细节，我先推荐${cultural.name}；更喜欢山水和户外观察，就选${outdoors.name}。这是按看点给的建议，不要求一次逛完。`:`想先选一个，我建议从${places[0].name}开始，围绕上面的主要看点慢慢看；如果另一处的主题更合口味，就把它作为这次的首选。`;
 const pacing=senior?'具体走多远由长辈的体力决定，选一段能轻松结束的游览；若需要轮椅或推车，把入口与所需设施单独查询。':family?'让孩子先选一个想看的细节，再一起描述和比较，走累了就停，不为了打卡赶下一处。':'选定一处后，再结合出发地和可用时间衔接路线。';
 return{kind:'guide',speaker:host,content:[opening,sections,options,pacing].join('\n\n'),sources,links:places.map(node=>({label:node.name,url:'/nodes/'+node.id})),source:'已审风物对比',evidenceGroups:reviewedEvidence(sources),suggest:places.map(node=>'围绕'+node.name+'安排轻松的一日游')};
}
