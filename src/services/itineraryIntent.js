export const itineraryWords = /一日游|两日游|[一二两三四五六七\d]+(?:天|日(?:自驾|亲子|旅游|旅行|游玩|游))|游玩路线|旅游路线|旅行路线|行程|怎么玩|怎么逛|(?:怎么|如何|怎样)(?:做)?安排|怎么串|串起来|一起逛|完整安排|替代.*(?:推荐|地方)|安排行程|路线推荐|推荐.*路线|itinerary/i;
// Travel imperatives also request a plan; a question mark is not required.
export const planningDirective = /(?:做|制作|制定|生成|规划|安排|给我).{0,8}(?:游玩|旅游|旅行|出行|行程|路线)(?:规划|计划|方案|安排)?|^(?:最后|最终|然后|接着|再)?(?:请|帮我)?规划(?:一下|行程|路线)[。？！?!\s]*$/;
