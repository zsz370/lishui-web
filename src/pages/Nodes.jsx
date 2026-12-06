import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { nodes, getNode } from '../data/nodes.js';
import { topics, getTopic, getGroup, belongsToTopic, collectionUrl, detailUrl } from '../data/collections.js';
import { getPersona, guideLink } from '../data/personas.js';
import { useItinerary } from '../data/store.jsx';
import Photo from '../components/Photo.jsx';
import NodeCard from '../components/NodeCard.jsx';
import { matchesNode, nodeSearchRank } from '../services/nodeSearch.js';
import { useSearchDraft } from '../services/useSearchDraft.js';
import './Nodes.css';

// 发现溧水：顶部一句 + 类别目录行 + 画册式分栏（左图右文，每组一行）。规范见 DESIGN.md。
export default function Nodes() {
  const [params, setParams] = useSearchParams();
  const topic = getTopic(params.get('topic'));
  const group = getGroup(topic, params.get('group'));
  const query = params.get('q') || '';
  const [limit, setLimit] = useState(6);
  const { add, has } = useItinerary();
  useEffect(() => setLimit(6), [query, topic?.id, group?.id]);
  const results = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return [];
    return nodes.filter(node => matchesNode(node, keyword)).sort((a, b) => nodeSearchRank(b, keyword) - nodeSearchRank(a, keyword));
  }, [query]);
  const updateQuery = (value) => {
    const next = new URLSearchParams(params);
    if (value) next.set('q', value); else next.delete('q');
    setParams(next, { replace: true });
  };
  const search = useSearchDraft(query, updateQuery);
  const selectedNodes = (group?.nodeIds || []).map(getNode).filter(Boolean);
  const primary = selectedNodes[0];
  const guide = getPersona(primary?.expert || group?.expert);
  const primaryLink = primary ? detailUrl(primary.id, topic.id, group.id) : '/nodes';
  const searchDetailUrl = (nodeId) => {
    const origin = new URLSearchParams({ q: query });
    if (topic) origin.set('from', topic.id);
    return `/nodes/${nodeId}?${origin}`;
  };
  const directory = nodes.filter(node => belongsToTopic(node, topic));
  const joinAction = (node) => <button type="button" className="text-link" onClick={() => add(node.id)} disabled={has(node.id)}>{has(node.id) ? '已加入我的行程' : '+ 加入我的行程'}</button>;

  return (
    <div className="nodes-page">
      <section className="section page-hero">
        <img className="section-bg" src="/assets/catalog/street-wuxiang-town.jpg" alt="" fetchpriority="high" />
        <div className="section-inner">
          <div className="section-head">
            <p className="eyebrow">跟着心意，认识溧水</p>
            <h1>{topic ? topic.name : '探索溧水'}</h1>
            <p className="lead">{topic ? topic.description : '先选一个主题。山水、乡味与故事，慢慢遇见。'}</p>
          </div>
        </div>
      </section>

      <section className="section nodes-head">
        <div className="section-inner">
          <div className="nodes-search">
            <div className="field">
              <label htmlFor="explore-query">搜索想去的地方或想尝的味道</label>
              <input id="explore-query" type="search" autoComplete="off" value={search.value} onChange={search.onChange} onCompositionStart={search.onCompositionStart} onCompositionEnd={search.onCompositionEnd} />
            </div>
            {search.value && <button type="button" className="text-link" onClick={search.clear}>清空搜索</button>}
          </div>
          <nav className="nodes-catalog" aria-label={topic ? `${topic.name}主题` : '探索栏目'}>
            <ul className="catalog">
              {(topic ? topic.groups : topics).map((item, index) => <li key={item.id}>
                <Link className="catalog-row" to={topic ? collectionUrl(topic.id, item.id) : collectionUrl(item.id)} aria-current={topic && group?.id === item.id ? 'page' : undefined}>
                  <span className="catalog-index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="catalog-body">
                    <h3>{item.name}</h3>
                    <p>{topic ? item.subtitle : item.description}</p>
                  </span>
                  <span className="catalog-arrow" aria-hidden="true">→</span>
                </Link>
              </li>)}
            </ul>
          </nav>
          <div className="nodes-head-links">
            {topic && <Link className="text-link" to="/nodes">全部栏目</Link>}
            <Link className="text-link" to="/atlas">翻阅图鉴</Link>
            <a className="text-link" href="#explore-guide">让导游帮我选</a>
          </div>
          {!topic && <p className="note">不用一次看完所有风景。选一个喜欢的栏目，让导游陪你从一段故事开始。</p>}
        </div>
      </section>

      {query.trim() ? <section className="section nodes-results" aria-label="搜索结果" aria-live="polite">
        <div className="section-inner">
          <div className="section-head">
            <h2>找到 {results.length} 处相关内容</h2>
            <button type="button" className="text-link" onClick={() => updateQuery('')}>回到栏目</button>
          </div>
          {results.length === 0 ? <div className="nodes-empty">
            <h2>暂时没有找到这段关键词</h2>
            <p className="lead">试试“湖”“糕点”或一个地点的名字。</p>
            <button type="button" className="text-link" onClick={() => updateQuery('')}>按栏目慢慢逛</button>
          </div> : <>
            <ul className="nodes-album">
              {results.slice(0, limit).map((node) => <li key={node.id}><NodeCard node={node} to={searchDetailUrl(node.id)} /></li>)}
            </ul>
            {results.length > limit && <button type="button" className="text-link nodes-more" onClick={() => setLimit((value) => value + 6)}>查看更多搜索结果</button>}
          </>}
        </div>
      </section> : <>
        {topic && <section className="section section--deep nodes-feature" aria-labelledby="collection-title">
          <div className="section-inner">
            <article className="columns-2">
              <figure className="nodes-feature-figure">
                <Photo className="photo photo--wide" src={group.cover} alt={group.coverType === 'portrait' ? `${guide?.name}的数字导游形象` : `${group.name}代表照片`} eager sizes="(max-width: 767px) 92vw, 600px" />
                <figcaption className="note">{group.coverType === 'portrait' ? '数字导游形象 · AI 生成' : topic.eyebrow}</figcaption>
              </figure>
              <div className="nodes-feature-copy">
                <p className="eyebrow">{group.subtitle}</p>
                <h2 id="collection-title">{group.name}</h2>
                <p className="lead">{group.intro}</p>
                {primary && <div className="nodes-actions">
                  <Link className="ink-button" to={primaryLink}>从{primary.name}开始</Link>
                  <button type="button" className="text-link" onClick={() => add(primary.id)} disabled={has(primary.id)}>{has(primary.id) ? '已在我的行程' : '+ 加入我的行程'}</button>
                </div>}
                {guide && <div className="nodes-guide-link">
                  <Link className="text-link" to={`${primaryLink}#guide`}>{guide.name}陪你逛</Link>
                  <p className="note">想了解更多？问问这位数字导游。</p>
                </div>}
              </div>
            </article>
          </div>
        </section>}

        {topic && selectedNodes.length > 0 && <section className="section nodes-group" aria-labelledby="related-title">
          <div className="section-inner">
            <div className="section-head">
              <h2 id="related-title">顺着这个主题，再认识一点</h2>
              <p className="lead">按兴趣继续，不用一次看完</p>
            </div>
            <ul className="nodes-album">
              {selectedNodes.map((node) => <li key={node.id}><NodeCard node={node} to={detailUrl(node.id, topic.id, group.id)} action={joinAction(node)} /></li>)}
            </ul>
          </div>
        </section>}

        <section className="section nodes-directory" aria-labelledby="directory-title">
          <div className="section-inner">
            <div className="section-head">
              <h2 id="directory-title">{topic ? `${topic.name}，继续发现` : '想看的地方，都在这里'}</h2>
              <p className="lead">点开图片了解故事，喜欢的地方可以先加入行程。</p>
            </div>
            <ul className="nodes-album">
              {directory.slice(0, limit).map((node) => <li key={node.id}><NodeCard node={node} to={`/nodes/${node.id}`} action={joinAction(node)} /></li>)}
            </ul>
            {limit < directory.length && <button type="button" className="text-link nodes-more" onClick={() => setLimit((value) => value + 6)}>继续看更多地点</button>}
          </div>
        </section>
      </>}

      <section className="section section--deep nodes-guide" id="explore-guide" aria-labelledby="nodes-guide-title">
        <div className="section-inner">
          <div className="section-head">
            <p className="eyebrow">问淮源姐</p>
            <h2 id="nodes-guide-title">下一站，和导游一起选</h2>
            <p className="lead">{primary ? `正在看${primary.name}。可以问这里的故事，也可以问美食、天气和交通。` : '先告诉我想看风景、尝乡味还是逛街区，淮源姐会陪你一起安排。'}</p>
          </div>
          <Link className="text-link" to={guideLink({ nodeId: primary?.id })}>问淮源姐</Link>
        </div>
      </section>

      <section className="section nodes-atlas" aria-labelledby="explore-atlas-title">
        <div className="section-inner">
          <div className="section-head">
            <p className="eyebrow">翻一页，遇见另一种溧水</p>
            <h2 id="explore-atlas-title">还有一些风物，等你慢慢发现。</h2>
            <p className="lead">把山水、乡味、民俗与街区收进一本图鉴。看一张图，读一段介绍，找到下一处好奇。</p>
          </div>
          <Link className="text-link" to="/atlas">打开风物图鉴</Link>
        </div>
      </section>
    </div>
  );
}
