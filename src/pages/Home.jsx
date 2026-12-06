import { useState } from 'react';
import { Link } from 'react-router-dom';
import { host, guideLink } from '../data/personas.js';
import { topics, collectionUrl } from '../data/collections.js';
import { homeQuestions } from '../data/homeDiscovery.js';
import { useItinerary } from '../data/store.jsx';
import { responsiveHero } from '../data/responsiveMedia.js';
import { Reveal, RevealLines } from '../components/Reveal.jsx';
import GuideMedia from '../components/GuideMedia.jsx';
import './Home.css';

// 首页只有 4 屏：首屏大图、四类风物、问淮源姐、我的行程。规范见 DESIGN.md。
export default function Home() {
  const { items } = useItinerary();
  const [topicId, setTopicId] = useState(topics[0].id);
  const topic = topics.find(item => item.id === topicId) || topics[0];
  const photo = responsiveHero.lakeside;
  return <div className="home">
    <section className="home-hero" aria-labelledby="home-title">
      <img className="home-hero-photo" src={photo.src} srcSet={photo.srcSet} sizes="100vw" alt="溧水湖畔与山林的风景" fetchpriority="high" />
      <div className="home-hero-content">
        <RevealLines as="h1" id="home-title" lines={['山水之间', '遇见美溧']} />
        <Reveal className="home-hero-actions">
          <p>在秦淮源头，寻一段山水与烟火</p>
          <a className="enter-button" href="#home-topics">进入溧水</a>
        </Reveal>
      </div>
    </section>

    <section className="section" id="home-topics" aria-labelledby="topics-title">
      <Reveal className="section-inner">
        <div className="section-head">
          <p className="eyebrow">四类风物</p>
          <RevealLines as="h2" id="topics-title" lines={['从一处喜欢的地方开始']} />
        </div>
        <div className="home-topics">
          <figure className="home-topic-figure">
            <img className="photo" src={topic.cover} alt={`${topic.name}的风景`} loading="lazy" data-parallax="0.06" />
          </figure>
          <ol className="catalog">
            {topics.map((item, index) => <li key={item.id}>
              <Link className="catalog-row" to={collectionUrl(item.id)} onPointerEnter={() => setTopicId(item.id)} onFocus={() => setTopicId(item.id)}>
                <span className="catalog-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="catalog-body">
                  <h3>{item.name}</h3>
                  <p>{item.description}</p>
                </span>
                <span className="catalog-arrow" aria-hidden="true">→</span>
              </Link>
            </li>)}
          </ol>
        </div>
      </Reveal>
    </section>

    <section className="section section--photo" id="home-guide" aria-labelledby="guide-title">
      <img className="section-bg" src="/assets/images/hero-wuxiang.webp" alt="" loading="lazy" data-parallax="0.16" />
      <Reveal className="section-inner home-guide">
        <div className="home-guide-copy">
          <p className="eyebrow">问淮源姐</p>
          <RevealLines as="h2" id="guide-title" lines={['先问一个感兴趣的问题']} />
          <p className="lead">山水怎么逛，乡味怎么尝？把好奇说给淮源姐，她会带着已核对的资料回答。</p>
          <ul className="home-guide-questions">
            {homeQuestions.slice(0, 3).map(qa => <li key={qa.q}><Link className="text-link" to={guideLink({ nodeId: qa.nodeId, question: qa.q })}>{qa.q}</Link></li>)}
          </ul>
        </div>
        <figure className="home-guide-figure">
          <GuideMedia persona={host} alt="淮源姐的数字人形象" />
        </figure>
      </Reveal>
    </section>

    <section className="section section--photo" id="home-itinerary" aria-labelledby="itinerary-title">
      <img className="section-bg" src="/assets/catalog/street-tongji.jpg" alt="" loading="lazy" data-parallax="0.16" />
      <Reveal className="section-inner home-itinerary">
        <p className="eyebrow">我的行程</p>
        <RevealLines as="h2" id="itinerary-title" lines={[items.length ? `已选 ${items.length} 处` : '把喜欢的地方，留给下一程']} />
        <p className="lead">{items.length ? '补好日期、交通与停留安排，再把这一程带走。' : '看到喜欢的地方，点「加入我的行程」，再按自己的时间整理。'}</p>
        <Link className="enter-button enter-button--ink" to="/itinerary">整理我的行程</Link>
      </Reveal>
    </section>
  </div>;
}
