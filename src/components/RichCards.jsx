import { Link } from 'react-router-dom';
import { ArrowSquareOut, Bed, CalendarBlank, MapPin, MapTrifold, Plus, Star } from '@phosphor-icons/react';
import { getNode } from '../data/nodes.js';
import { stayPrice } from '../services/stayPresentation.js';
import './RichCards.css';

function StayCards({ data }) {
  const hotels = Array.isArray(data?.hotels) ? data.hotels.filter(hotel => hotel && hotel.name).slice(0, 4) : [];
  if (!hotels.length) return null;
  return <section className="rich-card stay-rich" aria-label="住宿查询结果">
    <header className="rich-card-head"><span><Bed size={17} aria-hidden="true" />住宿候选</span><small>{data.query?.checkInDate || ''}{data.query?.checkOutDate ? ` → ${data.query.checkOutDate}` : ''}</small></header>
    <div className="stay-card-scroller">{hotels.map((hotel, index) => <article key={`${hotel.name}-${index}`} className="stay-rich-card">
      <div className="stay-rich-top"><strong>{hotel.name}</strong><span className="stay-price">{stayPrice(hotel)}</span></div>
      <div className="stay-rich-meta">{hotel.score != null && <span><Star size={13} aria-hidden="true" />{hotel.score}分</span>}{hotel.hotelType && <span>{hotel.hotelType}</span>}{hotel.brandName && <span>{hotel.brandName}</span>}</div>
      {hotel.address && <p><MapPin size={13} aria-hidden="true" />{hotel.address}</p>}
      {hotel.url && <a href={hotel.url} target="_blank" rel="noreferrer">查看房型与入住条件<ArrowSquareOut size={13} aria-hidden="true" /></a>}
    </article>)}</div>
    <p className="rich-card-note">平台报价会变化，不代表已锁定客房；库存、早餐和取消政策请在详情页确认。</p>
  </section>;
}

function PlaceCards({ data }) {
  const places = Array.isArray(data?.places) ? data.places.filter(place => place && place.name).slice(0, 3) : [];
  if (!places.length) return null;
  return <section className="rich-card place-rich" aria-label="地图地点结果">
    <header className="rich-card-head"><span><MapPin size={17} aria-hidden="true" />地图定位</span><small>{data.provider || '高德地图'}</small></header>
    <ul>{places.map((place, index) => <li key={`${place.name}-${index}`}>
      <div><strong>{place.name}</strong>{place.address && <p>{place.address}</p>}{place.region && <small>{place.region}</small>}</div>
      {place.url && <a href={place.url} target="_blank" rel="noreferrer" aria-label={`在地图查看${place.name}`}>地图<ArrowSquareOut size={13} aria-hidden="true" /></a>}
    </li>)}</ul>
    <p className="rich-card-note">地点为本次查询参考，正式入口和实时接驳请以现场指引为准。</p>
  </section>;
}

function PlanCard({ plan, onAdopt, pending }) {
  if (!plan || !Array.isArray(plan.stops) || !plan.stops.length) return null;
  const days = [...new Set(plan.stops.map(stop => Number(stop.day) || 1))].sort((a, b) => a - b);
  return <section className="rich-card plan-rich" aria-label="推荐行程">
    <header className="rich-card-head"><span><MapTrifold size={17} aria-hidden="true" />{plan.title || '推荐行程'}</span><small>{plan.days || days.length}天{plan.nights ? `${plan.nights}晚` : ''}{plan.date ? ` · ${plan.date}` : ''}</small></header>
    <div className="plan-rich-days">{days.map(day => <section key={day} className="plan-rich-day">
      <h4><CalendarBlank size={14} aria-hidden="true" />第{day}天</h4>
      <ol>{plan.stops.filter(stop => (Number(stop.day) || 1) === day).map((stop, index) => {
        const node = stop.nodeId ? getNode(stop.nodeId) : undefined;
        return <li key={`${stop.nodeId || 'stop'}-${index}`}><span className="plan-stop-dot" aria-hidden="true" /><div><strong>{node?.name || stop.period || '休息'}</strong><small>{(()=>{const p=stop.period||'',n=stop.note||'';return n&&p&&n.startsWith(p)?n:[p,n].filter(Boolean).join(' · ');})()}</small></div>{node && <Link to={`/nodes/${node.id}`}>名片</Link>}</li>;
      })}</ol>
    </section>)}</div>
    {onAdopt && <button type="button" className="rich-plan-adopt" disabled={pending} onClick={() => onAdopt(plan)}><Plus size={15} aria-hidden="true" />用这份推荐生成行程</button>}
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
