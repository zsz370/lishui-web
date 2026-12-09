import { Link } from 'react-router-dom';
import { serviceUrl } from '../data/travelServices.js';
const shortcuts = [
  { id: 'weather', name: '查天气' },
  { id: 'stay', name: '选住宿' },
  { id: 'transport', name: '问交通' },
  { id: 'etiquette', name: '礼仪双语' },
];
export default function ServiceShortcuts({ compact = false }) {
  if (compact) {
    return <section className="service-shortcuts is-compact" aria-label="旅途服务">
      <div className="service-shortcuts-head">
        <p className="eyebrow">出发前，也照顾好日常</p>
        <Link className="text-link" to="/services">全部旅途服务</Link>
      </div>
      <ol className="service-shortcuts-list">{shortcuts.map((service, index) => <li key={service.id}>
        <Link className="text-link" to={serviceUrl(service.id)}>
          <span className="service-shortcuts-index">{String(index + 1).padStart(2, '0')}</span>
          <span>{service.name}</span>
        </Link>
      </li>)}</ol>
    </section>;
  }
  return <section className="service-shortcuts" aria-label="旅途服务">
    <div className="section-head">
      <p className="eyebrow">出发前，也照顾好日常</p>
      <h2>吃住行的小事，有人陪你想。</h2>
      <ol className="catalog">{shortcuts.map((service, index) => <li key={service.id}>
        <Link className="catalog-row" to={serviceUrl(service.id)}>
          <span className="catalog-index">{String(index + 1).padStart(2, '0')}</span>
          <span className="catalog-body"><h3>{service.name}</h3></span>
          <span className="catalog-arrow" aria-hidden="true">→</span>
        </Link>
      </li>)}</ol>
      <p><Link className="text-link" to="/services">全部旅途服务</Link></p>
    </div>
  </section>;
}
