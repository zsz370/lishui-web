// Independently sourced reference, not an approved QA or vector-index entry.
// Checked against this primary local-history publication on 2026-10-10.
const lishuiName = Object.freeze({
  id:'reference:lishui-name', status:'reference', scope:'region', kind:'fact', score:1,
  question:'溧水名字的由来',
  answer:'溧水这个名字与古水名“濑水”有关。按地方志的地名解释，当地县名取自水名；吴语里“濑”和“溧”的读音相近，“溧水”这个名称便与“濑水”联系起来。理解这个名字，可以先抓住“县以水得名”这条线：古水名是地名的来源，读音的演变又留下了今天使用的写法。名字背后，记录的是水系与当地历史地名之间的联系。',
  sources:[{label:'中国地情网《地名探源之溧水县》 · 来源《江苏地名溯源》',url:'https://zhongguodiqing.cn/dmty/202001/t20200102_5070116.shtml'}],
  checkedAt:'2026-10-10',
});
export function regionalReference(profile) {
  return profile.region==='lishui'&&profile.nameOrigin&&!profile.nodeId?lishuiName:undefined;
}
