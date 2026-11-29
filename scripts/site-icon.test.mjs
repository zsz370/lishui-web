import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('网页图标是独立山水桥拱标识，包含SVG与浏览器及手机兼容入口',async()=>{
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8'),icons=html.match(/<link[^>]+rel="(?:icon|apple-touch-icon)"[^>]+>/g);
  assert.equal(icons.length,4);assert(icons.every(tag=>!tag.includes('huaiyuanjie')&&!tag.includes('personas')));
  for(const tag of icons){const path=tag.match(/href="([^"]+)"/)[1];assert((await readFile(new URL('../public'+path,import.meta.url))).length>100);}
  const svg=await readFile(new URL('../public/assets/brand/lishui-mark-v1.svg',import.meta.url),'utf8');assert.match(svg,/viewBox="0 0 64 64"/);assert.match(svg,/天生桥/);assert.doesNotMatch(svg,/<image|<script|foreignObject|href=/);
});
test('ICO含16、32、48三个清晰尺寸，苹果触屏图标为180像素',async()=>{
  const ico=await readFile(new URL('../public/favicon.ico',import.meta.url));assert.equal(ico.readUInt16LE(0),0);assert.equal(ico.readUInt16LE(2),1);assert.equal(ico.readUInt16LE(4),3);
  for(const [index,size] of [16,32,48].entries()){const at=6+index*16;assert.equal(ico[at],size);assert.equal(ico[at+1],size);const length=ico.readUInt32LE(at+8),offset=ico.readUInt32LE(at+12);assert(offset+length<=ico.length);assert.equal(ico.subarray(offset,offset+8).toString('hex'),'89504e470d0a1a0a');}
  const png=await readFile(new URL('../public/assets/brand/apple-touch-icon-v1.png',import.meta.url));assert.equal(png.readUInt32BE(16),180);assert.equal(png.readUInt32BE(20),180);
});
