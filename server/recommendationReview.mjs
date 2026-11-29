// A single bounded review may remove a visit; it cannot invent a venue or facility.
export function reviewRecommendation(prepared,slots,extra) {
 const choices=slots.map(slot=>({...slot})),notes=[];let overnightNode=prepared.overnightNode;
 const start=extra.context?.departureDate,weather=extra.results.find(result=>result.kind==='weather');
 for(const day of weather?.days||[]){
  const number=start?Math.round((Date.parse(day.date)-Date.parse(start))/86400000)+1:0;
  if(number<1||number>prepared.context.days||!/暴雨|大雨|雷暴|雷雨|暴雪|大雪|台风|冰雹/.test(day.text))continue;
  for(const slot of choices)if(slot.day===number&&slot.role==='visit')slot.role='rest';
  if(number===1)overnightNode=null;
  notes.push(`第${number}天预报为${day.text}，这版先取消户外游览和晚间加点，把时间留给休息；天气好转后再选一处恢复。`);
 }
 const transport=extra.results.find(result=>result.kind==='transport');
 const limit=prepared.context.pace==='light'?60:90;
 for(const route of transport?.routes||[]){
  if(route.minutes<=limit)continue;
  const from=choices.find(slot=>slot.day===route.day&&slot.nodeId===route.fromNodeId&&slot.role==='visit');
  const to=choices.find(slot=>slot.day===route.day&&slot.nodeId===route.toNodeId&&slot.role==='visit');
  if(!from||!to)continue;
  to.role='rest';
  notes.push(`第${route.day}天两站之间本次地图参考约${route.minutes}分钟，接驳偏长，先保留前一站，后一段留给休息与返程。`);
 }
 return {slots:choices,prepared:{...prepared,overnightNode,header:prepared.header+(notes.length?'\n按本次查询调整\n'+notes.join('\n')+'\n':'')},notes,changed:notes.length>0};
}
