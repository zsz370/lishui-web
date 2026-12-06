import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { atlasEntries, atlasCategories, atlasSections, filterAtlas } from '../data/atlas.js';
import { getPersona, guideLink } from '../data/personas.js';
import Photo from '../components/Photo.jsx';
import { Reveal, RevealLines } from '../components/Reveal.jsx';
import './Atlas.css';
import { useSearchDraft } from '../services/useSearchDraft.js';

// 画册翻阅：左图右文，方向键翻页。规范见 DESIGN.md。
function AtlasBook({ category, entries }) {
  const [pageId, setPageId] = useState(entries[0].id);
  const index = Math.max(0, entries.findIndex(entry => entry.id === pageId));
  const entry = entries[index];
  function turn(direction) {
    const next = entries[index + direction];
    if (next) setPageId(next.id);
  }
  function keyboard(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
      || event.target.closest('button, a, summary, input, textarea, select')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      turn(event.key === 'ArrowLeft' ? -1 : 1);
    }
  }
  return <>
    <article className="atlas-book columns-2" tabIndex={0} aria-label={category+'图鉴，可用左右方向键翻页'} onKeyDown={keyboard}>
      <figure className="atlas-book-figure">
        <Link to={'/nodes/'+entry.id}><Photo className="photo photo--wide" src={entry.photo} alt={entry.name+'资料配图'} /></Link>
        <figcaption className="note">{entry.name}</figcaption>
      </figure>
      <div className="atlas-book-copy">
        <p className="eyebrow atlas-book-folio">{category}<span>{String(index+1).padStart(2,'0')} / {entries.length}</span></p>
        <h3><Link to={'/nodes/'+entry.id}>{entry.name}</Link></h3>
        <div className="atlas-book-description">{entry.introduction.map(paragraph=><p key={paragraph}>{paragraph}</p>)}</div>
        <Link className="text-link" to={'/nodes/'+entry.id}>打开风物名片</Link>
      </div>
    </article>
    <div className="atlas-pagination atlas-book-pagination">
      <button type="button" className="text-link" aria-label={category+'上一页'} disabled={index===0} onClick={()=>turn(-1)}>上一页</button>
      <p className="note" role="status" aria-live="polite" aria-atomic="true">{entry.name}<span>第{index+1} / {entries.length}页</span></p>
      <button type="button" className="text-link" aria-label={category+'下一页'} disabled={index===entries.length-1} onClick={()=>turn(1)}>下一页</button>
    </div>
  </>;
}

export default function Atlas() {
  const [params, setParams] = useSearchParams();
  const heading = useRef(null);
  const focusReader = useRef(Boolean(params.get('entry')));
  const category = atlasCategories.includes(params.get('cat')) ? params.get('cat') : undefined;
  const query = params.get('q') || '';
  const fullCatalog = params.get('view') === 'all';
  const search = useSearchDraft(query, value => update(undefined, value, undefined, true));
  const browsingCategory = category && category !== '全部' && !query ? category : undefined;
  const entries = filterAtlas(browsingCategory || '全部', query);
  const sections = atlasSections(query).filter(section => !browsingCategory || section.category === browsingCategory);
  const requested = params.get('entry');
  const bookOverview = !fullCatalog && !browsingCategory && !query && !requested;
  const index = entries.findIndex((entry) => entry.id === requested);
  const current = entries[index];
  const unavailable = requested && !atlasEntries.some((entry) => entry.id === requested);
  useEffect(() => {
    if (!focusReader.current || !current) return;
    focusReader.current = false;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [current?.id]);
  useEffect(() => {
    if (!requested && category && category !== '全部') document.getElementById('atlas-'+category)?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [category, requested]);
  function update(categoryValue, queryValue, id, replace = false) {
    const next = new URLSearchParams();
    if (fullCatalog) next.set('view','all');
    if (categoryValue && categoryValue !== '全部') next.set('cat', categoryValue);
    if (queryValue) next.set('q', queryValue);
    if (id) next.set('entry', id);
    setParams(next, { replace });
  }
  function select(id, focus = false) {
    if (focus && id === current?.id) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
      return;
    }
    focusReader.current = focus;
    update(browsingCategory, query, id);
  }
  function setView(mode) {
    const next = new URLSearchParams();
    if (mode === 'all') next.set('view', 'all');
    if (browsingCategory) next.set('cat', browsingCategory);
    if (query) next.set('q', query);
    if (requested) next.set('entry', requested);
    setParams(next);
  }
  function turn(direction) {
    const target = entries[index + direction];
    if (target) select(target.id, true);
  }
  function keyboard(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
      || event.target.closest('input, select, textarea, button, a, summary, [contenteditable="true"]')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      turn(event.key === 'ArrowLeft' ? -1 : 1);
    }
  }
  const guide = getPersona(current?.expert);
  const guideNote = current ? `当前翻到「${current.name}」，可以带着当前风物向淮源姐提问，之前的对话仍会保留。`
    : entries.length ? '看到感兴趣的风物，可以读完整介绍，再带着自己的问题和导游聊。'
      : '没有找到也没关系，可以把想了解的风物直接告诉导游。';
  return <div className="atlas-page">
    <section className="section section--photo atlas-intro">
      <img className="section-bg" src="/assets/images/hero-tianshengqiao.webp" alt="" fetchpriority="high" data-parallax="0.14" />
      <div className="section-inner">
        <Reveal className="section-head">
          <p className="eyebrow">山水与烟火，翻一页遇见</p>
          <RevealLines as="h1" lines={['溧水风物图鉴']} />
          <p className="lead">山水、美食、民俗、街区，沿着四类风物慢慢看。</p>
        </Reveal>
        <div className="atlas-view-bar">
          <div className="atlas-view-switch" role="group" aria-label="选择图鉴视图">
            <button type="button" aria-pressed={bookOverview} onClick={()=>setView('book')}>画册翻阅</button>
            <button type="button" aria-pressed={fullCatalog} onClick={()=>setView('all')}>全览网格</button>
          </div>
        </div>
        <div className="atlas-tools">
          {query && <p className="note atlas-result-count" role="status">找到{entries.length}项相关风物</p>}
          <div className="atlas-search">
            <label htmlFor="atlas-query" className="sr-only">搜索图鉴</label>
            <input id="atlas-query" type="search" autoComplete="off" value={search.value} onChange={search.onChange} onCompositionStart={search.onCompositionStart} onCompositionEnd={search.onCompositionEnd} />
            {search.value && <button type="button" className="text-link" aria-label="清空图鉴搜索" onClick={search.clear}>清空</button>}
          </div>
        </div>
        {(browsingCategory || fullCatalog) && <Link className="text-link atlas-category-back" to="/atlas">回到四类风物</Link>}
        {unavailable && <p className="note atlas-unavailable" role="status">链接中的条目暂未收录，请从当前图鉴继续翻阅。</p>}
      </div>
    </section>

    {sections.map(({ category: name, entries: group, total }, sectionIndex) => <section className={`section atlas-category-row${sectionIndex % 2 ? ' section--deep' : ''}`} id={'atlas-'+name} key={name} aria-labelledby={'atlas-category-'+name}>
      <div className="section-inner">
        <div className="section-head atlas-category-heading">
          <h2 id={'atlas-category-'+name}>{name}</h2>
          <p className="note">{query ? `${group.length} / ${total}` : total}项</p>
        </div>
        {bookOverview ? <AtlasBook category={name} entries={group} /> : group.length ? <ul className="atlas-category-grid catalog">{group.map(entry => <li key={entry.id}>
          <Link className="atlas-row-photo" to={'/nodes/'+entry.id}><Photo className="photo" src={entry.photo} alt={entry.name+'资料配图'} /></Link>
          <div className="atlas-row-copy">
            <h3><Link to={'/nodes/'+entry.id}>{entry.name}</Link></h3>
            <p>{entry.introduction[0]}</p>
          </div>
          <button type="button" className="text-link atlas-row-read" aria-expanded={entry.id === current?.id} aria-controls={entry.id === current?.id ? 'atlas-current-reader' : undefined} onClick={() => select(entry.id, true)}>读完整介绍</button>
        </li>)}</ul> : <p className="note atlas-category-empty">这一类没有匹配的风物。</p>}
        {current?.cat === name && <div id="atlas-current-reader" className="atlas-expanded-reader">
          <section className="atlas-reader columns-2" tabIndex={0} aria-label="图鉴阅读区，可用左右方向键翻阅" onKeyDown={keyboard}>
            <figure className="atlas-figure">
              <Photo className="photo photo--wide" src={current.photo} alt={`${current.name}资料配图`} eager fallback="暂无配图，先读一段介绍" />
              <figcaption className="note">{current.photo ? '配图来自团队提供资料；不代表当前季节或活动安排。' : '文字页 · 保留风物介绍'}</figcaption>
            </figure>
            <div className="atlas-copy">
              <p className="eyebrow atlas-folio">{current.cat}<span>{String(atlasEntries.findIndex((entry) => entry.id === current.id) + 1).padStart(2, '0')} / {atlasEntries.length}</span></p>
              <h2 ref={heading} tabIndex={-1}>{current.name}</h2>
              <div className="atlas-description">{current.introduction.map(paragraph=><p key={paragraph}>{paragraph}</p>)}</div>
              {current.introductionReviewNote && <p className="note atlas-note">{current.introductionReviewNote}</p>}
              <div className="atlas-actions">
                <Link className="ink-button" to={`/nodes/${current.id}`}>打开风物名片</Link>
                <Link className="text-link" to={guideLink({nodeId:current.id})}>向{guide?.name}提问</Link>
              </div>
              <details className="atlas-sources" key={current.id}>
                <summary>这段介绍的参考出处</summary>
                <ul>{current.introductionSources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>)}</ul>
              </details>
            </div>
          </section>
          <div className="atlas-pagination">
            <button type="button" className="text-link" disabled={index === 0} onClick={() => turn(-1)}>上一页</button>
            <p className="note" role="status" aria-live="polite" aria-atomic="true">第{index + 1} / {entries.length}页<span> · {current.name}</span></p>
            <button type="button" className="text-link" disabled={index === entries.length - 1} onClick={() => turn(1)}>下一页</button>
          </div>
          <p className="note atlas-key-hint">选择阅读区后，可用左右方向键翻页；也可从目录直接打开。</p>
          <button type="button" className="text-link" onClick={() => update(browsingCategory, query)}>收起完整介绍</button>
        </div>}
      </div>
    </section>)}

    {bookOverview && <section className="section atlas-full"><div className="section-inner"><Link className="ink-button" to="/atlas?view=all">查看完整图鉴</Link></div></section>}
    {!entries.length && <section className="section atlas-empty" role="status">
      <div className="section-inner atlas-empty-inner">
        <h2>这次还没有找到</h2>
        <p className="lead">换个名称，或回到完整图鉴慢慢翻。</p>
        <button type="button" className="text-link" onClick={search.clear}>清空搜索</button>
      </div>
    </section>}
    <section className="section" id="atlas-guide" aria-labelledby="atlas-guide-title">
      <div className="section-inner atlas-guide">
        <div className="section-head">
          <p className="eyebrow">问淮源姐</p>
          <h2 id="atlas-guide-title">这一页，还有哪些故事？</h2>
          <p className="lead">{guideNote}</p>
        </div>
        <div className="atlas-guide-actions">
          <Link className="text-link" to={guideLink({nodeId:current?.id})}>问淮源姐</Link>
          <Link className="text-link" to="/nodes">回到探索栏目</Link>
        </div>
      </div>
    </section>
  </div>;
}
