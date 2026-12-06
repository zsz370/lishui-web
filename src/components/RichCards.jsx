import { Link } from 'react-router-dom';
import { getNode } from '../data/nodes.js';
import { stayPrice } from '../services/stayPresentation.js';
import './RichCards.css';

// 工具与模型返回的结构化数据不能直接渲染：只接受字符串/数字，其余一律当作缺失。
const text = value => (typeof value === 'string' || typeof value === 'number') ? String(value) : '';
const items = value => Array.isArray(value) ? value.filter(Boolean) : [];
const webUrl = value => typeof value === 'string' && /^(?:https?:\/\/|\/)/.test(value) ? value : '';
const dayOf = stop => { const day = Number(stop?.day); return Number.isFinite(day) && day > 0 ? Math.floor(day) : 1; };

function StayCards({ data }) {
  const hotels = items(data?.hotels).filter(hotel => text(hotel.name)).slice(0, 4);
  if (!hotels.length) return null;
  return <section className="rich-result stay-result" aria-label="住宿查询结果">
    <header className="rich-result-head"><span>住宿候选</span><small>{text(data.query?.checkInDate)}{text(data.query?.checkOutDate) ? ` → ${text(data.query.checkOutDate)}` : ''}</small></header>
    <div className="stay-rows">{hotels.map((hotel, index) => <article key={`${text(hotel.name)}-${index}`} className="stay-row">
      <div className="stay-row-top"><strong>{text(hotel.name)}</strong><span className="stay-price">{stayPrice(hotel)}</span></div>
      <div className="stay-row-meta">{text(hotel.score) && <span>{text(hotel.score)}分</span>}{text(hotel.hotelType) && <span>{text(hotel.hotelType)}</span>}{text(hotel.brandName) && <span>{text(hotel.brandName)}</span>}</div>
      {text(hotel.address) && <p>{text(hotel.address)}</p>}
      {webUrl(hotel.url) && <a href={webUrl(hotel.url)} target="_blank" rel="noreferrer">查看房型与入住条件</a>}
    </article>)}</div>
    <p className="rich-result-note">平台报价会变化，不代表已锁定客房；库存、早餐和取消政策请在详情页确认。</p>
  </section>;
}

function PlaceCards({ data }) {
  const places = items(data?.places).filter(place => text(place.name)).slice(0, 3);
  if (!places.length) return null;
  return <section className="rich-result place-result" aria-label="地图地点结果">
    <header className="rich-result-head"><span>地图定位</span><small>{text(data.provider) || '高德地图'}</small></header>
    <ul className="place-rows">{places.map((place, index) => <li key={`${text(place.name)}-${index}`} className="place-row">
      <div><strong>{text(place.name)}</strong>{text(place.address) && <p>{text(place.address)}</p>}{text(place.region) && <small>{text(place.region)}</small>}</div>
      {webUrl(place.url) && <a href={webUrl(place.url)} target="_blank" rel="noreferrer" aria-label={`在地图查看${text(place.name)}`}>地图</a>}
    </li>)}</ul>
    <p className="rich-result-note">地点为本次查询参考，正式入口和实时接驳请以现场指引为准。</p>
  </section>;
}

function PlanCard({ plan, onAdopt, pending }) {
  const stops = items(plan?.stops);
  if (!stops.length) return null;
  const days = [...new Set(stops.map(dayOf))].sort((a, b) => a - b);
  const nights = Number(plan.nights), dayCount = Number(plan.days);
  return <section className="rich-result plan-result" aria-label="推荐行程">
    <header className="rich-result-head"><span>{text(plan.title) || '推荐行程'}</span><small>{Number.isInteger(dayCount) && dayCount > 0 ? dayCount : days.length}天{Number.isInteger(nights) && nights > 0 ? `${nights}晚` : ''}{text(plan.date) ? ` · ${text(plan.date)}` : ''}</small></header>
    <div className="plan-days">{days.map(day => <section key={day} className="plan-day">
      <h3>第{day}天</h3>
      <ol>{stops.filter(stop => dayOf(stop) === day).map((stop, index) => {
        const node = getNode(stop.nodeId);
        const period = text(stop.period), note = text(stop.note);
        return <li key={`${text(stop.nodeId) || 'stop'}-${index}`}><div><strong>{node?.name || period || '休息'}</strong><small>{note && period && note.startsWith(period) ? note : [period, note].filter(Boolean).join(' · ')}</small></div>{node && <Link to={`/nodes/${node.id}`}>名片</Link>}</li>;
      })}</ol>
    </section>)}</div>
    {onAdopt && <button type="button" className="text-link rich-plan-adopt" disabled={pending} onClick={() => onAdopt(plan)}>用这份推荐生成行程</button>}
  </section>;
}

export default function RichMessage({ message, onAdopt, pending }) {
  if (!message || message.isDraft || message.incomplete || message.role === 'host') return null;
  return <>
    <StayCards data={message.stayData} />
    <PlaceCards data={message.mapData} />
    <PlanCard plan={message.recommendedPlan} onAdopt={onAdopt} pending={pending} />
  </>;
}
