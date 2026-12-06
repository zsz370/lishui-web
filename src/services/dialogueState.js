import { getNode } from '../data/nodes.js';
import { normalizeGuidePreferences, rememberGuideInput } from '../data/guideMemory.js';
import { dialogueContext, mentionedPlaces, isSocialQuestion, independentIntroduction, pluralPlaceReference, requestHistory } from './conversationContext.js';
import { destinationStatement, tripDuration } from './tripConditions.js';
import { visibleAnswerText } from './answerText.js';
import { recommendationContext } from './recommendationContext.js';
import { extractTripContext } from './chatContext.js';
import { calendarQuestion } from './calendarQuestion.js';
import { normalizeHotelState, extractHotelPreferences } from './stayPreferences.js';
import {validDate} from '../data/itinerary.js';

const tasks = ['knowledge','planning','stay','weather','transport','etiquette','shopping','support','conversation'];
const ids = value => [...new Set((Array.isArray(value)?value:[]).filter(id=>typeof id==='string'&&getNode(id)))].slice(0,12);
const text = value => typeof value==='string'?value.trim().slice(0,300):'';
export function normalizeDialogueState(raw) {
  const value=raw?.version===1?raw:{};
  const sequence=Number.isSafeInteger(value.sequence)&&value.sequence>=0?Math.min(value.sequence,100000):0;
  const conditions={};
  for(const [key,item] of Object.entries(value.conditions||{}).slice(0,16)){
    if(!['budget','companions','transport','area','checkInDate','checkOutDate','weatherDate','weatherDates','weatherLocation','origin','destination','mode','days','tripBudget','departureDate','returnDate'].includes(key))continue;
    if(key==='weatherLocation'&&!['lishui','nanjing'].includes(item?.value))continue;
    if(typeof item?.value==='string'&&item.value.length<=120&&Number.isSafeInteger(item.turn)&&item.turn>0&&item.turn<=sequence)conditions[key]={value:item.value,turn:item.turn};
  }
  return {version:1,sequence,task:tasks.includes(value.task)?value.task:undefined,
    anchor:text(value.anchor),anchors:(Array.isArray(value.anchors)?value.anchors:[]).filter(x=>typeof x?.content==='string'&&Number.isSafeInteger(x.turn)&&x.turn>0&&x.turn<=sequence).slice(-4).map(x=>({content:text(x.content),turn:x.turn})),
    topicIds:ids(value.topicIds),acceptedIds:ids(value.acceptedIds),rejectedIds:ids(value.rejectedIds),candidateIds:ids(value.candidateIds),
    focusId:getNode(value.focusId)?.id,
    preferences:normalizeGuidePreferences(value.preferences),conditions,
    planning:normalizePlanning(value.planning),
    stay:normalizeHotelState(value.stay),lastHotels:(Array.isArray(value.lastHotels)?value.lastHotels:[]).filter(name=>typeof name==='string'&&name.length<=120).slice(0,20),
    pendingFields:(Array.isArray(value.pendingFields)?value.pendingFields:[]).filter(x=>typeof x==='string'&&/^[a-z-]{1,40}$/.test(x)).slice(0,8)};
}
function normalizePlanning(raw={}) {
  raw=raw&&typeof raw==='object'?raw:{};
  return {days:Number.isInteger(raw.days)&&raw.days>=1&&raw.days<=7?raw.days:1,nights:Number.isInteger(raw.nights)&&raw.nights>=0&&raw.nights<=6?raw.nights:0,durationGiven:raw.durationGiven===true,dates:[...new Set((Array.isArray(raw.dates)?raw.dates:[]).filter(validDate))].sort().slice(0,7),
    month:/^(?:十[一二]?|[一二三四五六七八九]|1[0-2]|[1-9])月$/.test(raw.month||'')?raw.month:'',holiday:raw.holiday==='国庆'?'国庆':'',
    profile:['scenery','family','culture','lake','city'].includes(raw.profile)?raw.profile:'scenery',pace:raw.pace==='light'?'light':'normal'};
}

// These are original user statements, not model-authored summaries or fact evidence.
export function applyDialogueState(input, raw) {
  const state=normalizeDialogueState(raw);
  const history=[...(Array.isArray(input.history)?input.history:[])];
  const anchors=state.anchors.filter(x=>!history.some(item=>item.role==='user'&&item.content===x.content)).map(x=>({role:'user',content:x.content}));
  const scoped={...input,dialogueState:state,preferences:{...state.preferences,...input.preferences}};
  return {...scoped,history:requestHistory([...anchors,...history],scoped)};
}

export function rememberDialogueQuestion(raw,input,{today}={}) {
  const state=normalizeDialogueState(raw),sequence=state.sequence+1;
  const scoped=applyDialogueState(input,state),context=dialogueContext(scoped),question=String(input.question||'');
  if(isSocialQuestion(question)||calendarQuestion(question))return{...state,sequence};
  const independent=context.task==='conversation'||independentIntroduction(question);
  const remembered=rememberGuideInput(scoped.preferences,question,context.node,today,scoped.history);
  const rejected=new Set([...state.rejectedIds,...context.excluded]);
  for(const node of context.mentioned)rejected.delete(node.id);
  let accepted=state.acceptedIds.filter(id=>!rejected.has(id));
  if(destinationStatement(question,context.task))accepted=ids([...accepted,...context.mentioned.map(n=>n.id)]);
  if(pluralPlaceReference(question)&&/安排|想去|想看|就去/.test(question))accepted=ids([...accepted,...context.references.map(n=>n.id)]);
  const preferences=remembered.preferences;
  if(/不住这个区域|不要这个区域|换个区域|不限区域/.test(question)){delete preferences.destination;delete preferences.area;accepted=[];}
  const conditions={...state.conditions};
  for(const [key,value] of Object.entries(preferences))if(value!==state.preferences[key])conditions[key]={value,turn:sequence};
  for(const key of Object.keys(state.preferences))if(!preferences[key])delete conditions[key];
  const duration=context.task==='weather'?undefined:tripDuration(question);if(duration)conditions.days={value:String(duration.days),turn:sequence};
  if(remembered.planPatch.budget)conditions.tripBudget={value:String(remembered.planPatch.budget),turn:sequence};
  const trip=extractTripContext(scoped,context.node,today?{today}:{});
  if(trip.weatherDates?.length)conditions.weatherDates={value:trip.weatherDates.join(','),turn:sequence};
  if(context.task==='weather'&&trip.weatherDates?.length){preferences.weatherDate=trip.weatherDates[0];conditions.weatherDate={value:trip.weatherDates[0],turn:sequence};}
  if(context.task==='planning'||context.task==='weather'&&!trip.locationAssumed)conditions.weatherLocation={value:trip.location,turn:sequence};
  for(const key of ['departureDate','returnDate'])if(trip[key]&&trip[key]!==state.conditions[key]?.value)conditions[key]={value:trip[key],turn:sequence};
  const significant=context.mentioned.length||context.correction||duration||Object.values(conditions).some(x=>x.turn===sequence)||!context.continuation;
  const anchors=significant?[...state.anchors.filter(x=>x.content!==text(question)),{content:text(question),turn:sequence}].slice(-4):state.anchors;
  return normalizeDialogueState({...state,sequence,task:independent?'conversation':context.task||state.task,
    anchor:!context.continuation||!state.anchor?question:state.anchor,anchors,
    topicIds:independent?[]:context.mentioned.length?context.mentioned.map(n=>n.id):state.topicIds.filter(id=>!rejected.has(id)),
    focusId:independent?undefined:context.mentioned.length===1||context.references.length===1?context.node?.id:context.mentioned.length>1?undefined:state.focusId,
    acceptedIds:independent&&context.task!=='conversation'?[]:accepted,rejectedIds:[...rejected],candidateIds:independent?[]:state.candidateIds.filter(id=>!rejected.has(id)),preferences,conditions,
    planning:context.task==='planning'?recommendationContext(scoped):state.planning,
    stay:context.task==='stay'?extractHotelPreferences(scoped):state.stay});
}

export function rememberDialogueAnswer(raw,reply,question) {
  const state=normalizeDialogueState(raw);
  if(reply?.contextState?.version===1&&reply.contextState.sequence===state.sequence)return normalizeDialogueState(reply.contextState);
  if(isSocialQuestion(question)||calendarQuestion(question)||reply?.incomplete||['unavailable','casual'].includes(reply?.kind))return state;
  const candidates=mentionedPlaces(visibleAnswerText(reply)).positive.map(node=>node.id).filter(id=>!state.rejectedIds.includes(id));
  const pendingFields=(Array.isArray(reply?.choiceGroups)?reply.choiceGroups:[]).filter(group=>group&&typeof group.id==='string').map(group=>group.id);
  const ordinalFocus=/第[一二三四五六七八九十\d]+(?:个|处|站)/.test(question)&&candidates.every(id=>state.topicIds.includes(id));
  const hotels=Array.isArray(reply?.stayData?.hotels)?reply.stayData.hotels:[];
  return normalizeDialogueState({...state,pendingFields,
    ...(hotels.length?{lastHotels:hotels.map(hotel=>hotel?.name).filter(name=>typeof name==='string'&&name.length<=120)}:{}),
    ...(candidates.length?(state.task==='knowledge'?{topicIds:ordinalFocus?state.topicIds:candidates}:{candidateIds:candidates}):{})});
}
