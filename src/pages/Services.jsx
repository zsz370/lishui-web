import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { travelServices, getTravelService, serviceUrl, stayDefaults, serviceSources } from '../data/travelServices.js';
import { getPersona } from '../data/personas.js';
import PageGuide from '../components/PageGuide.jsx';
import WeatherPanel from '../components/WeatherPanel.jsx';
import StayPlanner from '../components/StayPlanner.jsx';
import './Services.css';

export default function Services() {
  const [params] = useSearchParams();
  const service = getTravelService(params.get('service')) || travelServices[0];
  const guide = getPersona(service.expert);
  const [preferences, setPreferences] = useState(stayDefaults);
  return <div className="services">
    <section className="section page-hero">
      <img className="section-bg" src="/nodes/n_tsq.jpg" alt="" fetchpriority="high" />
      <div className="section-inner">
        <div className="section-head">
          <p className="eyebrow">玩得尽兴，也过得从容</p>
          <h1>旅途服务</h1>
          <p className="lead">住宿、天气、交通和日常需求，直接问淮源姐。</p>
          <p><Link className="text-link" to="/">回到会客厅</Link></p>
        </div>
        <nav className="services-menu" aria-label="旅途服务分类">
          {travelServices.map((item) => <Link key={item.id} to={serviceUrl(item.id)} className={item.id === service.id ? 'is-selected' : ''} aria-current={item.id === service.id ? 'page' : undefined}>{item.shortName}</Link>)}
        </nav>
      </div>
    </section>

    <section className="section section--deep" aria-labelledby="service-title">
      <div className="section-inner">
        <div className="section-head">
          <p className="eyebrow">{guide.name}</p>
          <h2 id="service-title">{service.name}</h2>
          <p className="lead">{service.description}</p>
        </div>
        <div className="columns-2">
          <section className="services-info" aria-label={`${service.name}资料与建议`}>
            {service.id === 'weather' ? <WeatherPanel /> : service.id === 'stay' ? <StayPlanner onPreferences={setPreferences} /> : <div className="services-reading">
              <h3>先把这几件事想清楚</h3>
              <ul className="services-points">{service.points.map((point) => <li key={point}>{point}</li>)}</ul>
              {service.id === 'transport' && <div className="services-block">
                <h4>怎么到溧水？</h4>
                <p><strong>高铁：</strong>在12306按出发站与到达站核对车次，到站后再安排接驳。</p>
                <p><strong>地铁：</strong>S7与S9服务方向不同，按实际目的地查看当日线路与换乘。</p>
                <p><strong>自驾：</strong>核对景区正式入口、停车场与返程路线，不默认有空位或充电桩。</p>
                <a className="text-link" href={serviceSources.transit.url} target="_blank" rel="noreferrer">查看最新地铁调整参考</a>
              </div>}
              {service.id === 'support' && <div className="services-block">
                <h4>紧急危险，先联系现场人员</h4>
                <p>公安110 · 医疗急救120 · 火警119</p>
                <p className="note">网页提供指引，不能代替报警、救援或现场登记。</p>
                <a className="text-link" href={serviceSources.hotlines.url} target="_blank" rel="noreferrer">电话来源：南京市政府</a>
              </div>}
              {service.id === 'etiquette' && <div className="services-phrases">
                <p><strong>May I take a photo here?</strong><span>请问这里可以拍照吗？</span></p>
                <p><strong>Where is the restroom, please?</strong><span>请问洗手间在哪里？</span></p>
                <p><strong>Could you help me, please?</strong><span>请问可以帮我一下吗？</span></p>
              </div>}
              {service.id === 'accessibility' && <Link className="text-link" to={serviceUrl('stay')}>一起考虑住宿条件</Link>}
              {service.id === 'shopping' && <Link className="text-link" to="/nodes?topic=flavors&group=sweet">认识糕点与乡味</Link>}
              {service.id === 'planning' && <Link className="ink-button" to="/itinerary">整理我的行程</Link>}
            </div>}
          </section>
          <section className="services-guide" aria-label={`${guide.name}服务咨询`}>
            <PageGuide service={service} title={`问问${service.name}`} prompts={service.prompts} preferences={preferences} />
          </section>
        </div>
      </div>
    </section>

    <section className="section">
      <div className="section-inner section-head">
        <p className="note">可查询天气、住宿报价、地点路线与译文；淮源姐结合你的条件整理安排。房型库存、末班车、设施与订单规则请向对应经营方确认。</p>
        <p><Link className="text-link" to="/itinerary">看看我的行程</Link></p>
      </div>
    </section>
  </div>;
}
