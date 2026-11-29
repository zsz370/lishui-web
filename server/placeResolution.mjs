import {nodeNames} from '../src/services/conversationContext.js';
import {validPoint} from '../src/data/itinerary.js';

export function resolvePlace(data,query,node) {
 const normalized=text=>String(text||'').replace(/^(?:(?:南京市?|溧水区?))+/,'').replace(/\s/g,'');
 const names=node?nodeNames(node).map(normalized):[normalized(query)];
 let candidates=(data.places||[]).filter(place=>validPoint(place.location)&&(!node||!place.adcode||place.adcode==='320117'));
 const precise=candidates.filter(place=>names.some(name=>normalized(place.name)===name||normalized(place.name)===name+'景区'||normalized(place.name)===name+'风景区'||normalized(place.name)===name+'入口'));
 if(precise.length)candidates=precise;
 else if(node)candidates=candidates.filter(place=>names.some(name=>normalized(place.name).includes(name)));
 const addressed=candidates.filter(place=>place.address&&String(query).includes(place.address));
 if(addressed.length)candidates=addressed;
 candidates=[...new Map(candidates.map(place=>[place.location,place])).values()];
 return {place:candidates.length===1?candidates[0]:undefined,candidates:candidates.slice(0,5)};
}
export function placeChoices(resolution,query,{origin,destination,selectOrigin=false,key}={}) {
 return [{id:(selectOrigin?'transport-origin':'transport-destination')+(key?'-'+key:''),prompt:`请选择${selectOrigin?'出发地':'目的地'}，地图返回了多个位置`,choices:resolution.candidates.map(place=>{
  const chosen=place.name+(place.address?'（'+place.address+'）':''),from=selectOrigin?chosen:origin,to=selectOrigin?destination:chosen;
  return{label:`${place.name}${place.address?' · '+place.address:''}`,question:`${from?'从'+from:''}去${to}，查询交通路线`};
 })}];
}
