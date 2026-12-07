import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { host, PERSONA_ASSET_VERSION } from '../src/data/personas.js';
import { guideAnimationSource } from '../src/services/guideAnimation.js';
import { nearMessageEnd, messageScrollUpdate } from '../src/services/chatViewport.js';
import { exportPageHeight, EXPORT_HEIGHT, EXPORT_FIRST_LINE, EXPORT_LINE_HEIGHT, EXPORT_BODY_SIZE, EXPORT_ROWS, paginateExport, restoreExportText, wrapExportText } from '../src/data/itineraryExport.js';

function webpChunks(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
  const chunks = [];
  for (let offset = 12; offset < bytes.length;) {
    const size = bytes.readUInt32LE(offset + 4);
    assert(offset + 8 + size <= bytes.length);
    chunks.push({ name: bytes.toString('ascii', offset, offset + 4), data: bytes.subarray(offset + 8, offset + 8 + size) });
    offset += 8 + size + (size % 2);
  }
  return chunks;
}

for (const name of ['poster', 'dock', 'avatar']) test(`淮源姐${name}形象为带透明通道的静态图`, async () => {
  const bytes = await readFile(new URL(`../public/assets/personas/transparent/01_huaiyuanjie-${name}.webp`, import.meta.url));
  const header = webpChunks(bytes).find(chunk => chunk.name === 'VP8X');
  assert(header, 'VP8X header');
  assert(header.data[0] & 0x10, 'Alpha flag');
  assert(!(header.data[0] & 0x02), '静态图不带动画');
  assert(bytes.length < 400_000);
});

test('动态形象是带透明通道的 20 帧循环动图，体积在预算内', async () => {
  for (const [name, limit] of [['idle', 600_000], ['speaking', 600_000], ['idle-sm', 350_000], ['speaking-sm', 350_000]]) {
    const bytes = await readFile(new URL(`../public/assets/personas/transparent/01_huaiyuanjie-${name}.webp`, import.meta.url));
    const chunks = webpChunks(bytes);
    const header = chunks.find(chunk => chunk.name === 'VP8X');
    assert(header, `${name} VP8X header`);
    assert(header.data[0] & 0x10, `${name} Alpha flag`);
    assert(header.data[0] & 0x02, `${name} 动画标记`);
    assert.equal(chunks.filter(chunk => chunk.name === 'ANMF').length, 20, `${name} 帧数`);
    assert(bytes.length <= limit, `${name} 体积 ${bytes.length}`);
  }
});

test('动图按说话状态与屏幕尺寸选择，未知角色不拼造媒体路径', () => {
  const version = `?v=${PERSONA_ASSET_VERSION}`;
  assert.equal(guideAnimationSource(host), `/assets/personas/transparent/01_huaiyuanjie-idle.webp${version}`);
  assert.equal(guideAnimationSource(host, true), `/assets/personas/transparent/01_huaiyuanjie-speaking.webp${version}`);
  assert.equal(guideAnimationSource(host, false, true), `/assets/personas/transparent/01_huaiyuanjie-idle-sm.webp${version}`);
  assert.equal(guideAnimationSource(host, true, true), `/assets/personas/transparent/01_huaiyuanjie-speaking-sm.webp${version}`);
  assert.equal(guideAnimationSource({}), undefined);
});
test('手机和桌面在底部阅读时，流式增量与最终答案持续跟随', () => {
  for (const clientHeight of [240, 360, 540]) {
    let position={scrollHeight:1200,clientHeight,scrollTop:1200-clientHeight};
    let pinned=nearMessageEnd(position);
    for (const growth of [20, 200, 800, 45]) {
      position.scrollHeight+=growth;
      const next=messageScrollUpdate(position,{pinned});
      assert.equal(next.top,position.scrollHeight-clientHeight);
      assert.equal(next.showLatest,false);position.scrollTop=next.top;pinned=next.pinned;
    }
  }
});
test('上滑阅读旧消息后，新回答不抢位置；点击最新恢复连续跟随', () => {
  const position={scrollHeight:2000,clientHeight:400,scrollTop:350};
  assert(!nearMessageEnd(position));
  position.scrollHeight+=500;
  const reading=messageScrollUpdate(position,{pinned:false});
  assert.equal(reading.top,350);assert(reading.showLatest);assert(!reading.pinned);
  const latest=messageScrollUpdate(position,{pinned:false,force:true});
  assert.equal(latest.top,2100);assert(latest.pinned);assert(!latest.showLatest);
  position.scrollTop=latest.top;position.scrollHeight+=300;
  assert.equal(messageScrollUpdate(position,{pinned:latest.pinned}).top,2400);
});

test('发送下一问或重试主动定位最新，空对话恢复欢迎内容', () => {
  const position={scrollHeight:1800,clientHeight:300,scrollTop:100};
  assert.equal(messageScrollUpdate(position,{pinned:false,force:true}).top,1500);
  assert.deepEqual(messageScrollUpdate({scrollHeight:280,clientHeight:400,scrollTop:100},{pinned:false,hasMessages:false}),{top:0,pinned:true,showLatest:false});
});

test('键盘和屏幕尺寸改变时，底部跟随与旧消息位置分别保持', () => {
  for (const clientHeight of [180, 320, 600]) {
    const position={scrollHeight:2400,clientHeight,scrollTop:400};
    assert.equal(messageScrollUpdate(position,{pinned:true}).top,2400-clientHeight);
    assert.equal(messageScrollUpdate(position,{pinned:false}).top,400);
  }
  assert.equal(messageScrollUpdate({scrollHeight:500,clientHeight:400,scrollTop:600},{pinned:false}).top,100);
  assert(nearMessageEnd({scrollHeight:400,clientHeight:400,scrollTop:0}));
});
test('短行程卡自适应高度，长行程分页保留原文且正文不碰页脚', () => {
  assert(exportPageHeight(8) < EXPORT_HEIGHT);
  assert.equal(exportPageHeight(EXPORT_ROWS), EXPORT_HEIGHT);
  for (let count=1;count<=EXPORT_ROWS;count++) assert(EXPORT_FIRST_LINE+(count-1)*EXPORT_LINE_HEIGHT+EXPORT_BODY_SIZE < exportPageHeight(count)-110);
  const text='游览日：2026-10-10\n'+Array.from({length:20},(_,i)=>`${i+1}. 无想山\n自填备注：和孩子慢慢走。`).join('\n');
  const pages=paginateExport(wrapExportText(text,line=>line.length*32,654));
  assert(pages.length>1); assert.equal(restoreExportText(pages.flat()),text);
  assert.throws(()=>exportPageHeight(25));
});
