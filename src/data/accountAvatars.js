// Only these local images are accepted. Avatar metadata never grants permissions.
export const accountAvatars = [
  { id:'initials', label:'名字头像' },
  { id:'lake', label:'湖畔', src:'/assets/catalog/lake-dongping.webp' },
  { id:'mountain', label:'无想山', src:'/nodes/n_wx.jpg' },
  { id:'bridge', label:'天生桥', src:'/nodes/n_tsq.jpg' },
  { id:'plum', label:'梅花', src:'/assets/catalog/orchard-plum.png' },
];
export const validAvatarId = value => typeof value === 'string' && accountAvatars.some(item => item.id === value);
export const getAccountAvatar = id => accountAvatars.find(item => item.id === id) || accountAvatars[0];
