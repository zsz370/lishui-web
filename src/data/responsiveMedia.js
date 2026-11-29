// 响应式展示图由 npm run assets:responsive 生成；原图继续作为失败回退。
import { generatedPhotos } from './responsiveMedia.generated.js';

export const responsivePhotos = generatedPhotos;

const hero = (name, original, width) => {
  const src = '/assets/display/' + name + '-960.webp';
  return {
    src,
    srcSet: '/assets/display/' + name + '-640.webp 640w, ' + src + ' 960w, ' + original + ' ' + width + 'w',
  };
};

export const responsiveHero = {
  lakeside: hero('hero-lakeside', '/assets/images/hero-lakeside.webp', 1800),
  wuxiang: hero('hero-wuxiang', '/assets/images/hero-wuxiang.webp', 1280),
  bridge: hero('hero-tianshengqiao', '/assets/images/hero-tianshengqiao.webp', 1280),
};
