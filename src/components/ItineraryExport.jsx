import { useEffect, useState } from 'react';
import { EXPORT_WIDTH, EXPORT_BODY_SIZE, EXPORT_LINE_HEIGHT, EXPORT_MARGIN, EXPORT_FIRST_LINE, wrapExportText, paginateExport, exportPageHeight } from '../data/itineraryExport.js';
import './ItineraryExport.css';
import { planStorageNote } from '../data/itinerary.js';

const font = `${EXPORT_BODY_SIZE}px "Microsoft YaHei", sans-serif`;
const serif = '"Lishui Site Serif", "Songti SC", "STSong", "SimSun", serif';
const noPages = [];
export default function ItineraryExport({ text, fullText = text, detailed = false, savedLocally, showTitle = true }) {
  const [prepared, setPrepared] = useState({}), [page, setPage] = useState(0), [rendered, setRendered] = useState({}), [error, setError] = useState('');
  const pages = prepared.text === text ? prepared.pages : noPages;
  const image = rendered.page === page && rendered.text === text ? rendered.src : '';
  useEffect(() => {
    let cancelled = false;
    setRendered({}); setPrepared({}); setPage(0); setError('');
    const prepare = async () => {
      try {
        let timer;
        try { await Promise.race([document.fonts.ready, new Promise((resolve) => { timer = window.setTimeout(resolve, 2000); })]); } finally { window.clearTimeout(timer); }
        if (cancelled) return;
        const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
        ctx.font = font;
        setPrepared({ text, pages: paginateExport(wrapExportText(text, (line) => ctx.measureText(line).width, EXPORT_WIDTH - EXPORT_MARGIN * 2)) });
      } catch { if (!cancelled) setError('此浏览器暂不能生成图片，请复制下面的完整行程文字。'); }
    };
    prepare(); return () => { cancelled = true; };
  }, [text]);
  useEffect(() => {
    if (!pages[page]) return;
    try {
      const canvas = document.createElement('canvas'); canvas.width = EXPORT_WIDTH; canvas.height = exportPageHeight(pages[page].length);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
      ctx.fillStyle = '#f3efe6'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#5f594e'; ctx.font = `22px ${serif}`; ctx.fillText('遇见美溧 / 随身行程', EXPORT_MARGIN, 58);
      ctx.fillStyle = '#22201c'; ctx.font = `500 38px ${serif}`; ctx.fillText('我的溧水旅程', EXPORT_MARGIN, 112);
      ctx.font = '22px "Microsoft YaHei", sans-serif'; ctx.fillText(`规划草稿 · 第${page + 1}张 / 共${pages.length}张`, EXPORT_MARGIN, 155);
      ctx.strokeStyle = '#d8d2c4'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(EXPORT_MARGIN, 180); ctx.lineTo(EXPORT_WIDTH-EXPORT_MARGIN, 180); ctx.stroke();
      ctx.textBaseline = 'top';
      for (const [index, row] of pages[page].entries()) {
        ctx.font = /^(\d+\. |游览日：)/.test(row.text) ? `bold ${font}` : font;
        ctx.fillStyle = /^(冲突|待确认)/.test(row.text) ? '#a3392b' : '#22201c';
        ctx.fillText(row.text, EXPORT_MARGIN, EXPORT_FIRST_LINE + index * EXPORT_LINE_HEIGHT);
      }
      ctx.strokeStyle = '#d8d2c4'; ctx.beginPath(); ctx.moveTo(EXPORT_MARGIN, canvas.height-110); ctx.lineTo(EXPORT_WIDTH - EXPORT_MARGIN, canvas.height-110); ctx.stroke();
      ctx.fillStyle = '#5f594e'; ctx.font = '20px "Microsoft YaHei", sans-serif'; ctx.fillText('费用与安排为个人规划，出发前核准。', EXPORT_MARGIN, canvas.height-90);
      ctx.fillText(`遇见美溧 · ${page + 1} / ${pages.length}`, EXPORT_MARGIN, canvas.height-50);
      setRendered({ page, text, height:canvas.height, src: canvas.toDataURL('image/png') });
    } catch { setError('此浏览器暂不能生成图片，请复制下面的完整行程文字。'); setRendered({}); }
  }, [pages, page, text]);
  return <section className="itinerary-export" aria-label={showTitle ? undefined : '随身行程卡'} aria-labelledby={showTitle ? 'itinerary-export-title' : undefined}>
    {showTitle && <h2 id="itinerary-export-title" tabIndex="-1">随身行程卡</h2>}
    <p className="note">{detailed ? '详细版保留来源、导航和全部待确认项；内容较长时分页保存。' : '精简版只展示已填安排，省略空字段。关键冲突仍保留；完整核对清单与出处可在下方展开。'}</p>
    <p className="note">图片包含你填写的出行备注；请确认后再分享。{planStorageNote(savedLocally)}</p>
    <div className="itinerary-export-controls">
      <div className="field"><label htmlFor="itinerary-export-page">选择图片</label><select id="itinerary-export-page" value={page} disabled={!pages.length} onChange={(event) => setPage(Number(event.target.value))}>{pages.map((items, index) => <option key={index} value={index}>第{index + 1}张 / 共{pages.length}张</option>)}</select></div>
      {image && <a className="ink-button" href={image} download={`遇见美溧-随身行程-${page + 1}of${pages.length}.png`}>下载第{page + 1}张图片</a>}
    </div>
    {error ? <p className="note itinerary-export-error" role="status">{error}</p> : image ? <figure className="itinerary-export-figure"><img src={image} width={EXPORT_WIDTH} height={rendered.height} alt={`随身行程卡第${page + 1}张，共${pages.length}张。完整文字在下方。`} /><figcaption className="note">750 × {rendered.height}像素 · 可下载后放大查看</figcaption></figure> : <p className="note" role="status">正在生成行程图片…</p>}
    <details className="itinerary-export-text">
      <summary>完整行程文字与可点击导航</summary>
      <div className="itinerary-export-text-body">
        {fullText.split('\n').map((line, index) => {
          const match = line.match(/^(导航|返程导航)：(https:\/\/uri\.amap\.com\/navigation\?.+)$/);
          return <p key={index}>{match ? <a href={match[2]} target="_blank" rel="noreferrer">{match[1]}：打开高德路线</a> : line}</p>;
        })}
        <div className="field"><label htmlFor="export-copy-text">复制受限时，全选下面的文字</label><textarea id="export-copy-text" readOnly value={fullText} rows={7} onFocus={(event) => event.target.select()} /></div>
      </div>
    </details>
  </section>;
}
