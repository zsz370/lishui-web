import {host} from '../src/data/personas.js';
import {mentionedPlaces,isStandaloneQuestion,isSocialQuestion,pluralPlaceReference} from '../src/services/conversationContext.js';
import {visibleAnswerText} from '../src/services/answerText.js';
import {collectCollaboration} from '../src/services/guideCollaboration.js';
import {calendarQuestion} from '../src/services/calendarQuestion.js';
import {rememberGuideInput} from '../src/data/guideMemory.js';
import {routeServices} from '../src/services/travelAdvice.js';
import {normalizeDialogueState,rememberDialogueQuestion,rememberDialogueAnswer} from '../src/services/dialogueState.js';
import {isItineraryRecommendation} from '../src/services/itineraryRecommendation.js';
import {extractTripContext} from '../src/services/chatContext.js';
import {hasDatePhrase,tripDuration} from '../src/services/tripConditions.js';
import {forecastRangeCount} from '../src/services/travelDates.js';

// Each item reuses the existing workflow and safety checks. No model rewrites the combined answer.
export async function answerQuestionTasks(input,tasks,run,{signal,onProgress=()=>{},onAnswer=()=>{}}={}) {
  if(tasks.length>6)return{kind:'needs_input',speaker:host,content:`这条消息包含${tasks.length}项提问。为免查询超时，请分批提问，每批最多6项。`,sources:[],links:[],suggest:[tasks.slice(0,6).map(task=>task.question).join('，'),tasks.slice(6).map(task=>task.question).join('，')]};
  const answers=[],trace=[];let explicitNode,explicitPlaces=[],weatherPeriod,partState=normalizeDialogueState(input.dialogueState);
  let partHistory=input.history||[];
  const common=tasks[0].conditions||[],preferences=common.length?rememberGuideInput(input.preferences||{},common.join('，'),undefined,undefined,input.history).preferences:input.preferences;
  let workingPreferences=preferences;
  partState={...partState,preferences:preferences||{}};
  // A real trip request can supply the date to an earlier omitted-date weather question.
  // Calendar questions never establish a departure or a hotel check-in.
  const datedTrips=tasks.map(task=>({...input,question:[task.question,...common].join('，')})).filter(part=>hasDatePhrase(part.question)&&isItineraryRecommendation(part));
  const tripDates=[...new Set(datedTrips.flatMap(part=>{const context=extractTripContext(part);return context.dateAlternatives?[]:context.travelDates||[context.departureDate];}).filter(Boolean))].sort();
  for(const [index,task] of tasks.entries()){
    signal?.throwIfAborted();
    const positive=mentionedPlaces(task.question).positive;
    if(positive.length)explicitPlaces=positive;
    if(positive.length===1)explicitNode=positive[0].id;
    else if(positive.length>1)explicitNode=undefined;
    const suffix=':question'+(index+1),rename=id=>id+suffix;
    const travel=!calendarQuestion(task.question)&&!isStandaloneQuestion(task.question)&&!isSocialQuestion(task.question);
    const services=routeServices(task.question);
    const conditions=!travel?[]:services.length===1&&services[0]==='weather'?common.filter(text=>hasDatePhrase(text)||/溧水|南京|城区|市区/.test(text)&&!/预算|自驾|开车|公交|地铁/.test(text)):services.length?common:common.filter(text=>!/入住|退房|出发|返程|预算|\d+\s*(?:元|块|以内|以下)|今天|明天|后天|\d{1,2}月/.test(text));
    const earlierPlaces=mentionedPlaces(partHistory.filter(message=>message.role==='user').at(-1)?.content||'').positive;
    const weatherDates=tripDates.length&&routeServices(task.question).includes('weather')&&!hasDatePhrase(task.question)&&forecastRangeCount(task.question)===undefined?tripDates:[];
    const partInput={...input,history:partHistory.slice(-6),preferences:{...workingPreferences,...weatherDates.length?{weatherDate:weatherDates[0]}:{}},question:[task.question,...conditions,...weatherDates.length?[weatherDates.join('和')]:[]].join('，'),...explicitNode&&!positive.length&&travel?{nodeId:explicitNode}:!positive.length&&travel&&earlierPlaces.length>1?{nodeId:undefined}: {}};
    // A later plan in this same message can use the user's earlier forecast dates.
    // Independent weather questions still never change a stored itinerary's duration.
    const planning=isItineraryRecommendation({...partInput,dialogueState:partState});
    const keepTrip=/(?:保留|沿用|不变|原先|原来|之前|刚才).*(?:天数|行程|日期)|(?:天数|行程|日期).*不变/.test(partInput.question);
    if(planning&&weatherPeriod?.length&&!keepTrip&&!hasDatePhrase(partInput.question)&&!tripDuration(partInput.question,{today:input.requestDate}))partInput.question+='，'+weatherPeriod.join('和')+'去玩';
    if(routeServices(task.question).includes('weather'))weatherPeriod=extractTripContext({...partInput,dialogueState:partState}).weatherDates;
    try{
      const ambiguous=explicitPlaces.length>1&&!positive.length&&travel&&!pluralPlaceReference(task.question)&&/它|门票|票价|历史|名字|由来|看点|怎么去|怎么走/.test(task.question);
      const reply=ambiguous?{kind:'needs_input',speaker:host,content:'你想了解哪一处？选一站，我接着回答。',sources:[],links:[],operations:{route:['reference-clarify']},choiceGroups:[{id:'reference-place',prompt:'选择刚才提到的地点',choices:explicitPlaces.map(node=>({label:node.name,question:node.name+'，'+task.question}))}]}:await run(partInput,{
        conversationState:partState,
        onProgress:event=>{const taskEvent={...event,taskId:rename(event.taskId),dependsOn:(event.dependsOn||[]).map(rename)};trace.push(taskEvent);onProgress(taskEvent);},
        onAnswer:event=>{
          // Keep ordinary conversation's actual tokens and the existing display gate.
          if(event.type==='delta')onAnswer({...event,taskId:event.taskId==='conversation'?'conversation':rename(event.taskId)});
          else if(event.taskId!=='conversation')onAnswer({...event,taskId:rename(event.taskId)});
        },
      });
      answers.push({question:task.label,reply});
      if(partState)partState=rememberDialogueAnswer(rememberDialogueQuestion(partState,partInput,{today:input.requestDate}),reply,partInput.question);
      if(travel)workingPreferences=partState.preferences;
      partHistory=[...partHistory,{role:'user',content:partInput.question},{role:'expert',content:visibleAnswerText(reply).slice(0,4000)}];
    }catch(error){
      signal?.throwIfAborted();
      const reply={kind:'unavailable',speaker:host,content:'这部分查询没有完成，可以单独重试这个问题。',suggest:[task.question],sources:[],links:[]};
      answers.push({question:task.label,reply});const event={taskId:'question'+suffix,agentId:host.id,tools:[],status:'failed'};trace.push(event);onProgress(event);
      partHistory=[...partHistory,{role:'user',content:partInput.question}];
    }
  }
  signal?.throwIfAborted();
  const replies=answers.map(item=>item.reply),unique=(values,key)=>[...new Map(values.map(item=>[key(item),item])).values()];
  const finalTrace=unique(trace,event=>event.taskId);
  const sources=unique(replies.flatMap(reply=>[...(reply.sources||[]),...(reply.sourceUrl?[{label:reply.source||'参考资料',url:reply.sourceUrl}]:[]),...(reply.detailSections||[]).flatMap(section=>section.sources||[])]),source=>source.url);
  const plans=replies.filter(reply=>reply.recommendedPlan);
  // Save the state produced by each actual workflow, rather than reclassifying the full sentence as only weather.
  const baseSequence=input.dialogueState?.sequence||0,sequence=baseSequence+1;
  const lastPlan=answers.findLast(item=>item.reply.recommendedPlan);
  const contextState=normalizeDialogueState({...partState,...lastPlan?{task:'planning',anchor:lastPlan.question,pendingFields:(lastPlan.reply.choiceGroups||[]).map(group=>group.id)}:{},sequence,conditions:Object.fromEntries(Object.entries(partState.conditions).map(([key,item])=>[key,{...item,turn:item.turn>baseSequence?sequence:item.turn}])),anchors:partState.anchors.map(anchor=>({...anchor,turn:anchor.turn>baseSequence?sequence:anchor.turn}))});
  const result={kind:replies.some(reply=>reply.kind==='unavailable')?'unavailable':replies.some(reply=>reply.kind==='needs_input')?'needs_input':plans.length===1?'planning':replies.every(reply=>reply.kind==='casual')?'casual':'guide',speaker:host,contextState,
    content:answers.map((item,index)=>`${index+1}. ${item.question}\n${visibleAnswerText(item.reply)}`).join('\n\n'),
    source:sources.length?'分项答复的参考资料':'分项答复',sources,links:unique(replies.flatMap(reply=>reply.links||[]),link=>link.url),
    choiceGroups:unique(replies.flatMap(reply=>reply.choiceGroups||[]),group=>group.id),
    relatedTopics:unique(replies.flatMap(reply=>reply.relatedTopics||[]),topic=>topic.nodeId),suggest:[...new Set(replies.flatMap(reply=>reply.suggest||[]))].slice(0,6),
    ...plans.length===1?{recommendedPlan:plans[0].recommendedPlan}:{},
    operations:{trace:finalTrace,route:['split',...new Set(replies.flatMap(reply=>reply.operations?.route||[]))]},collaboration:collectCollaboration(replies.map(reply=>({...reply,evidenceGroups:reply.evidenceGroups||reply.collaboration?.groups})),finalTrace),questionAnswers:answers,
  };
  onAnswer({taskId:'conversation',type:'complete',speaker:host,reply:result});return result;
}
