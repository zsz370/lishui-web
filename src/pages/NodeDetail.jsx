import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getNode } from '../data/nodes.js';
import { getPersona, guideLink } from '../data/personas.js';
import { getNodeCollection, getTopic, getGroup, collectionUrl } from '../data/collections.js';
import { nodePhotos } from '../data/nodeMedia.js';
import { responsivePhotos } from '../data/responsiveMedia.js';
import NodeVisitGuide from '../components/NodeVisitGuide.jsx';
import { useItinerary } from '../data/store.jsx';
import { nodeReading } from '../services/nodeReading.js';
import './NodeDetail.css';

// 风物名片：一张干净大图 + 标题 + 窄栏正文 + 出处；相关风物用目录行。规范见 DESIGN.md。
export default function NodeDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const node = getNode(id);
  const { add, has } = useItinerary();
  if (!node) return <div className="node-detail">
    <section className="section">
      <div className="section-inner node-detail-missing">
        <h1>这段旅程暂时没有找到</h1>
        <Link className="text-link" to="/nodes">回到探索栏目</Link>
      </div>
    </section>
  </div>;
  const persona = getPersona(node.expert);
  const origin = getNodeCollection(id);
  const topic = getTopic(params.get('from')) || origin?.topic;
  const group = getGroup(topic, params.get('group') || origin?.group.id);
  const searchQuery = params.get('q');
  const searchOrigin = new URLSearchParams({ q: searchQuery || '' });
  if (params.get('from')) searchOrigin.set('topic', params.get('from'));
  const back = searchQuery ? `/nodes?${searchOrigin}` : topic ? collectionUrl(topic.id, group?.id) : '/nodes';
  const introduction = node.introduction;
  const heroPath = nodePhotos[node.id], heroPhoto = responsivePhotos[heroPath];
  const reading = nodeReading(node.id);
  const sources = [...new Map([...node.introductionSources, ...reading.flatMap(section => section.sources)].map(source => [source.url, source])).values()];
  const related = topic ? [...new Set(topic.groups.flatMap(item => item.nodeIds))].filter(nodeId => nodeId !== id).slice(0, 3).map(getNode).filter(Boolean) : [];
  return <div className="node-detail">
    <section className="section page-hero node-detail-hero">
      <img className="section-bg" src={heroPhoto?.src || heroPath} srcSet={heroPhoto?.srcSet} sizes={heroPhoto?.srcSet ? '100vw' : undefined} alt="" fetchpriority="high" />
      <div className="section-inner">
        <Link className="text-link" to={back}>回到{searchQuery ? '搜索结果' : topic?.name || '探索栏目'}</Link>
        <div className="section-head node-detail-title">
          <p className="eyebrow">{group?.name || node.cat} · 简介</p>
          <h1>{node.name}</h1>
        </div>
      </div>
    </section>

    <section className="section node-detail-head">
      <div className="section-inner">
        {(node.photoCaption || node.photoCredit) && <p className="note">{[node.photoCaption, node.photoCredit].filter(Boolean).join(' · ')}</p>}
        <div className="node-detail-body">
          <div className="node-detail-description">{introduction.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
          {reading.map(section => <section key={section.id} className="node-detail-reading"><h2>{section.title}</h2><p>{section.content}</p></section>)}
          {node.introductionReviewNote && <details className="node-detail-extra"><summary>这段资料的说明</summary><p>{node.introductionReviewNote}</p></details>}
          <div className="node-detail-actions">
            <button className="ink-button" type="button" onClick={() => add(node.id)} disabled={has(node.id)}>{has(node.id) ? '已加入我的行程' : '+ 加入我的行程'}</button>
            <Link className="text-link" to="/itinerary">看看我的行程</Link>
            <Link className="text-link" to={guideLink({ nodeId: node.id })}>向{persona.name}提问</Link>
            {node.id === 'c_ldl' && <Link className="text-link" to="/culture/dragon">用三道小题认识骆山大龙</Link>}
          </div>
          <NodeVisitGuide nodeId={node.id} />
          {node.facts && <details className="node-detail-extra"><summary>再了解一点</summary><ul>{node.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul></details>}
          <details className="node-detail-sources" aria-label="简介参考资料"><summary>阅读参考资料</summary>{sources.map((source) => <a key={source.url} className="text-link" href={source.url} target="_blank" rel="noreferrer">{source.label}</a>)}</details>
        </div>
      </div>
    </section>

    <section className="section section--deep node-detail-guide" id="guide" aria-labelledby="node-guide-title">
      <div className="section-inner">
        <div className="section-head">
          <p className="eyebrow">问淮源姐</p>
          <h2 id="node-guide-title">关于{node.name}，继续问淮源姐</h2>
          <p className="lead">把感兴趣的地方和出行需求告诉我，我们接着聊。</p>
        </div>
        <Link className="text-link" to={guideLink({ nodeId: node.id })}>问淮源姐</Link>
      </div>
    </section>

    {topic && <section className="section node-detail-related" aria-labelledby="detail-related-title">
      <div className="section-inner">
        <div className="section-head">
          <h2 id="detail-related-title">沿这个主题，继续看一看。</h2>
          <p className="lead">从{topic.name}里，选择下一处好奇。</p>
        </div>
        <ul className="catalog">
          {related.map((item, index) => <li key={item.id}>
            <Link className="catalog-row" to={`/nodes/${item.id}`}>
              <span className="catalog-index">{String(index + 1).padStart(2, '0')}</span>
              <span className="catalog-body">
                <h3>{item.name}</h3>
                <p>{item.summary}</p>
              </span>
              <span className="catalog-arrow" aria-hidden="true">→</span>
            </Link>
          </li>)}
        </ul>
      </div>
    </section>}
  </div>;
}
