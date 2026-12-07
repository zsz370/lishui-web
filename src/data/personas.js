// 当前产品只有淮源姐，退役角色素材与历史记录已归档。
import { agentPersona } from './agentPersona.js';
export const HOST_ID = '01_huaiyuanjie';
// 形象素材文件名不带内容哈希，浏览器与 CDN 会按 immutable 缓存 30 天；换图必须改版本号，已缓存的旧图才会失效。
export const PERSONA_ASSET_VERSION = '20261207';
const personaAsset = name => `/assets/personas/transparent/01_huaiyuanjie-${name}.webp?v=${PERSONA_ASSET_VERSION}`;
export const host = {
  id: HOST_ID, name: agentPersona.name, category: 'guide', color: '#325b46',
  domain: '你的溧水旅行向导', tagline: '山水、乡味、乡里故事，陪你慢慢认识溧水。',
  intro: agentPersona.opening.capabilities,
  destination: '/guide', action: '和淮源姐聊聊', transparent: true,
  portrait: personaAsset('poster'),
  avatar: personaAsset('avatar'),
  motionPoster: personaAsset('poster'),
  dock: personaAsset('dock'),
  // 透明动图：站立与说话两段；窄屏用低分辨率版本。
  portraitMotion: {
    idle: personaAsset('idle'),
    speaking: personaAsset('speaking'),
  },
  portraitMotionCompact: {
    idle: personaAsset('idle-sm'),
    speaking: personaAsset('speaking-sm'),
  },
};
export const personas = [host];
export const getPersona = (id = HOST_ID) => id === HOST_ID ? host : undefined;
export const guideUrl = () => '/guide';
export const guideLink = ({nodeId, serviceId, question} = {}) => {
  const params = new URLSearchParams();
  if(nodeId) params.set('node',nodeId); if(serviceId) params.set('service',serviceId); if(question) params.set('q',question);
  return '/guide'+(params.size?'?'+params:'');
};
