import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getNode } from '../data/nodes.js';
import { getPersona } from '../data/personas.js';
import { useItinerary } from '../data/store.jsx';
import { calculatePlan, exportPlan, exportPlanSummary, formatTime, navigationUrl, numberValue, planWeather, routeMinutes, transportNames, validDate } from '../data/itinerary.js';
import { queryLeg } from '../services/itinerary.js';
import { getWeather } from '../services/weather.js';
import ItineraryPlacePicker from '../components/ItineraryPlacePicker.jsx';
import ServiceShortcuts from '../components/ServiceShortcuts.jsx';
import ItineraryExport from '../components/ItineraryExport.jsx';
import OverlayDialog from '../components/OverlayDialog.jsx';
import PageGuide from '../components/PageGuide.jsx';
import { getTravelService } from '../data/travelServices.js';
import { themeRoutes } from '../data/themeRoutes.js';
import './Itinerary.css';
import AccountPlanSave from '../components/AccountPlanSave.jsx';
import DateField from '../components/DateField.jsx';

const checkedTime = (value) => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '查询时间未知';

const quickScenes = [
  { id: 'food', label: '风景与逛吃', notice: '已载入无想山与通济街草案，按日期分配地点并核对交通。' },
  { id: 'culture', label: '无车的一日文化游', notice: '已载入无车文化游草案，请补充实际出行条件。' },
  { id: 'rain', label: '遇雨，保留文化体验', notice: '已载入雨天调整草案；请确认周园展陈是否开放与沿途室外路段。' },
];

function Field({ id, label, value, onChange, ...inputProps }) {
  if (inputProps.type === 'date') return <DateField id={id} label={label} value={value} onChange={onChange} min={inputProps.min} max={inputProps.max} />;
  return <div className="field"><label htmlFor={id}>{label}</label><input id={id} value={value} onChange={(event) => onChange(event.target.value)} {...inputProps} /></div>;
}

function Leg({ leg, plan }) {
  const route = plan.routes[leg.key], minutes = routeMinutes(route), url = navigationUrl(leg, plan.mode);
  return <div className="itinerary-leg">
    <div className="itinerary-leg-row">
      <span>{leg.from.name} → {leg.to.name}</span>
      {minutes !== null
        ? <span>地图估时 {minutes} 分钟{route.distance !== null && Number.isFinite(route.distance) ? ` · ${(route.distance / 1000).toFixed(1)} km` : ''}</span>
        : <span className="itinerary-unknown">{route?.status === 'unreachable' ? '未找到可达方案' : route?.status === 'unavailable' ? `查询未完成：${route.message}` : route?.checkedAt ? '保存的路线已过期，请重新查询' : '交通耗时待查询'}</span>}
      {url && <a className="text-link" href={url} target="_blank" rel="noreferrer">打开导航</a>}
    </div>
    {route?.checkedAt && <small>高德地图 · 查询于 {checkedTime(route.checkedAt)}（北京时间）</small>}
    {minutes !== null && (route.buses?.length > 0 || route.steps?.length > 0) && <details><summary>查看路线参考</summary><p>{route.buses?.length ? route.buses.join(' → ') : route.steps.join('；')}</p></details>}
  </div>;
}

function summarizeExtras(plan) {
  const parts = [];
  if (plan.adults) parts.push(`成人${plan.adults}人`);
  if (plan.children !== '' && Number(plan.children) > 0) parts.push(`儿童${plan.children}人`);
  if (plan.budget !== '') parts.push(`预算¥${plan.budget}`);
  if (plan.otherCost !== '') parts.push(`杂费¥${plan.otherCost}${plan.otherCostMax ? `—${plan.otherCostMax}` : ''}`);
  return parts.length ? parts.join(' · ') : '未填人数与预算';
}

function summarizeStopMeta(item, stop) {
  const timeText = item.arrival !== null || item.departure !== null ? `${formatTime(item.arrival)} — ${formatTime(item.departure)}` : '时段待排';
  const placeText = stop.place?.name || '入口待确认';
  const stayText = stop.stay ? `${stop.stay}分钟` : '';
  const costText = numberValue(stop.cost) !== null ? `¥${stop.cost}` : '';
  return [timeText, placeText, stayText, costText].filter(Boolean).join(' · ');
}

function stopIsEmpty(stop) {
  return !stop.place && !stop.stay && !stop.cost && !stop.arrival && !stop.note;
}

export default function Itinerary() {
  const { plan, remove, clear, savedLocally, updatePlan, updateStop, move, applyScene, setRoute } = useItinerary();
  const [, refreshClock] = useState(Date.now);
  useEffect(() => { const timer = window.setInterval(() => refreshClock(Date.now()), 60000); return () => window.clearInterval(timer); }, []);
  const result = calculatePlan(plan);
  const [exportDetailed, setExportDetailed] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const fullText = exportPlan(plan, { savedLocally }), text = exportDetailed ? fullText : exportPlanSummary(plan, { savedLocally });
  const [preview, setPreview] = useState({ text, fullText });
  useEffect(() => { const timer = window.setTimeout(() => setPreview({ text, fullText }), 250); return () => window.clearTimeout(timer); }, [text, fullText]);
  const [notice, setNotice] = useState('');
  const [routing, setRouting] = useState(''), [weatherState, setWeatherState] = useState('');
  const [forecast, setForecast] = useState(null);
  const [expandedStops, setExpandedStops] = useState(() => (
    plan.stops.length === 1 && stopIsEmpty(plan.stops[0]) ? new Set([plan.stops[0].nodeId]) : new Set()
  ));
  const routeRequest = useRef(null), weatherRequest = useRef(0);
  const routeSignature = JSON.stringify(result.legs.map((leg) => [leg.id, leg.key]));
  useEffect(() => { routeRequest.current?.abort(); setRouting(''); return () => routeRequest.current?.abort(); }, [routeSignature]);
  useEffect(() => { weatherRequest.current += 1; setWeatherState(''); return () => { weatherRequest.current += 1; }; }, [plan.date]);

  const toggleStop = (nodeId) => setExpandedStops((prev) => {
    const next = new Set(prev);
    if (next.has(nodeId)) next.delete(nodeId); else next.add(nodeId);
    return next;
  });

  const loadScene = (sceneId, message) => {
    applyScene(sceneId);
    setExpandedStops(new Set());
    setNotice(message);
  };

  const copy = async () => {
    let timer;
    try {
      await Promise.race([navigator.clipboard.writeText(text), new Promise((resolve, reject) => { timer = window.setTimeout(() => reject(new Error('COPY_TIMEOUT')), 2000); })]);
      setNotice(`已复制${exportDetailed ? '详细' : '精简'}行程文字。出发前请查看完整核对清单。`);
    } catch {
      setExportOpen(true);
      setNotice('暂时无法自动复制，已为你打开导出窗口，可全选下方文字手动复制。');
    } finally { window.clearTimeout(timer); }
  };

  const calculateRoutes = async () => {
    if (!plan.mode) { setNotice('请先选择交通方式。'); return; }
    const ready = result.legs.filter((leg) => leg.from.place && leg.to.place);
    if (!ready.length) { setNotice('请先查地点并选用实际出发地、游览入口和返程终点。'); return; }
    routeRequest.current?.abort();
    const controller = new AbortController(); routeRequest.current = controller;
    let failures = 0;
    for (const leg of ready) {
      if (controller.signal.aborted) return;
      setRouting(`正在查询 ${leg.from.name} → ${leg.to.name}`);
      try {
        const route = await queryLeg(leg, plan.mode, controller.signal);
        if (!controller.signal.aborted) setRoute(leg.key, route);
      } catch (error) {
        if (controller.signal.aborted) return;
        failures += 1;
        setRoute(leg.key, { status: 'unavailable', message: error.message || '路线暂时无法查询', checkedAt: new Date().toISOString() });
      }
    }
    if (!controller.signal.aborted) { setRouting(''); setNotice(`已查询${ready.length}段交通${failures ? `，其中${failures}段失败，耗时保持未知` : ''}。未确认地点的路段仍需补充；公共交通班次请行前复核。`); }
  };

  const checkWeather = async (refresh = true) => {
    if (!validDate(plan.date)) { setWeatherState('请先填写有效的出行日期。'); return; }
    const token = ++weatherRequest.current;
    setWeatherState('正在核对出行日预报…');
    try {
      const weather = await getWeather('lishui', { refresh });
      if (weatherRequest.current !== token) return;
      setForecast(weather);
      const day = weather.days.find((entry) => entry.date === plan.date);
      updatePlan({ weather: day ? { ...day, provider: weather.provider, sourceUrl: weather.sourceUrl, fetchedAt: weather.fetchedAt, date: plan.date } : null });
      setWeatherState(day ? '已按出行日期核对预报。' : `当前仅有${weather.days[0]?.date}至${weather.days.at(-1)?.date}的预报，所选出行日期暂时无法核对。`);
    } catch (error) {
      if (weatherRequest.current === token) { setForecast(null); updatePlan({ weather: null }); setWeatherState(error.message && !/^WEATHER_/.test(error.message) ? error.message : '天气查询失败，请稍后重试，或查看天气服务。'); }
    }
  };

  useEffect(() => {
    if (!validDate(plan.date)) return;
    const timer = window.setTimeout(() => checkWeather(false), 450);
    return () => { window.clearTimeout(timer); weatherRequest.current += 1; };
  }, [plan.date]);

  const weather = planWeather(plan);
  const tripDays = forecast && Date.now() - forecast.fetchedAt < 600000 ? forecast.days.filter((day) => day.date >= plan.date && day.date <= (plan.returnDate || plan.date)) : [];
  const rain = plan.weatherCondition === 'rain' || weather && (/雨|雪|雷/.test(weather.text) || weather.rain >= 50);

  return <div className="itinerary-page">
    <section className="section page-hero">
      <img className="section-bg" src="/nodes/n_sj.jpg" alt="" fetchpriority="high" />
      <div className="section-inner">
        <div className="section-head">
          <p className="eyebrow">把喜欢的风景，放进这趟旅程</p>
          <h1>我的溧水行程</h1>
          <p className="lead">把想去的地方排好，带着行程出发。</p>
        </div>
      </div>
    </section>

    <div className="itinerary-layout">
      <div className="itinerary-editor">
        <div className="itinerary-head">
          <div className="itinerary-head-bar">
            <p className={savedLocally ? 'note' : 'note itinerary-error'}>{savedLocally ? '已保存在当前浏览器，刷新后可继续编辑；清空仅移除本机草稿。' : '当前浏览器无法保存。请在离开前复制或导出行程。'}</p>
            <div className="itinerary-actions" role="group" aria-label="行程操作">
              <AccountPlanSave />
              <a className="text-link" href="#itinerary-guide">问问淮源姐</a>
              <button type="button" className="text-link itinerary-danger-action" onClick={() => { routeRequest.current?.abort(); weatherRequest.current += 1; clear(); setExpandedStops(new Set()); setNotice('行程与个人安排已清空。'); }}>清空本机行程</button>
            </div>
          </div>
          {notice && <p className="itinerary-notice" role="status">{notice}</p>}
        </div>

        <section className="itinerary-block" aria-labelledby="scene-title">
          <div className="itinerary-block-head">
            <h2 id="scene-title">先从一次出行开始</h2>
            <p className="note">替换当前地点，保留已填出行条件</p>
          </div>
          <ul className="itinerary-drafts">
            {quickScenes.map((scene) => <li key={scene.id}><button type="button" className="text-link" onClick={() => loadScene(scene.id, scene.notice)}>{scene.label}</button></li>)}
          </ul>
          <details className="itinerary-more-drafts">
            <summary>更多主题草案（{themeRoutes.length} 条）</summary>
            <ul className="itinerary-theme-list">
              {themeRoutes.map((route) => <li key={route.id}>
                <div>
                  <strong>{route.name}</strong>
                  <p className="note">{route.description}</p>
                </div>
                <button type="button" className="text-link" onClick={() => loadScene(route.id, `已载入${route.name}草案。${route.description} ${route.unknowns}`)}>载入草案</button>
              </li>)}
            </ul>
          </details>
        </section>

        <section className="itinerary-block" aria-labelledby="basics-title">
          <div className="itinerary-block-head"><h2 id="basics-title">01 · 这次怎么出发</h2><p className="note">没有确定的条件可以留空</p></div>
          <div className="itinerary-fields">
            <Field id="plan-date" label="出行日期" type="date" value={plan.date} onChange={(date) => updatePlan({ date })} />
            <Field id="plan-return-date" label="返程日期" type="date" min={plan.date || undefined} value={plan.returnDate} onChange={(returnDate) => updatePlan({ returnDate })} />
            <Field id="plan-departure" label="出发时间" type="time" value={plan.departureTime} onChange={(departureTime) => updatePlan({ departureTime })} />
            <Field id="plan-return" label="返程日最晚返回时间" type="time" value={plan.returnTime} onChange={(returnTime) => updatePlan({ returnTime })} />
            <div className="field"><label htmlFor="plan-mode">交通方式</label><select id="plan-mode" value={plan.mode} onChange={(event) => updatePlan({ mode: event.target.value })}><option value="">未确定</option><option value="transit">公共交通</option><option value="walking">步行</option><option value="driving">自驾</option></select></div>
            <Field id="plan-goal" label="这次最想体验什么" value={plan.goal} maxLength={200} placeholder="例如：无想山看风景，通济街尝玉带糕" onChange={(goal) => updatePlan({ goal })} />
          </div>
          <p className="note" role="status">{validDate(plan.date) ? `${plan.date}天气：${weather ? `${weather.text} ${Math.round(weather.min)}—${Math.round(weather.max)}℃（${weather.provider}）` : weatherState || '即将核对预报…'}` : '选好出行日期后，会自动核对溧水城区天气。'}</p>
          <div className="itinerary-endpoints">
            <ItineraryPlacePicker id="plan-origin" label="出发地" value={plan.origin} onChange={(origin) => updatePlan({ origin })} />
            <ItineraryPlacePicker id="plan-destination" label="返程终点" value={plan.destination} onChange={(destination) => updatePlan({ destination })} />
          </div>
          <details className="itinerary-extra-fields">
            <summary>同行人数与预算（选填） · <span>{summarizeExtras(plan)}</span></summary>
            <div className="itinerary-fields">
              <Field id="plan-adults" label="成人（人）" type="number" min="1" max="30" step="1" value={plan.adults} onChange={(adults) => updatePlan({ adults })} />
              <Field id="plan-children" label="儿童（人）" type="number" min="0" max="30" step="1" value={plan.children} onChange={(children) => updatePlan({ children })} />
              <Field id="plan-budget" label="全员总预算（元）" type="number" min="0" value={plan.budget} onChange={(budget) => updatePlan({ budget })} />
              <Field id="plan-other-cost" label="交通、餐饮等自估（元）" type="number" min="0" value={plan.otherCost} onChange={(otherCost) => updatePlan({ otherCost })} />
              <Field id="plan-other-cost-max" label="交通餐饮区间上限（选填）" type="number" min="0" value={plan.otherCostMax} onChange={(otherCostMax) => updatePlan({ otherCostMax })} />
            </div>
            <p className="note">地点查询发送关键词到服务端与高德地图。人数、预算、备注仅保存在本地或你手动保存的账号行程卡中，不提交订单。</p>
          </details>
        </section>

        <section className="itinerary-block" aria-labelledby="stops-title">
          <div className="itinerary-block-head"><h2 id="stops-title">02 · 按天安排，慢慢游玩</h2><Link className="text-link" to="/nodes">再选一处</Link></div>
          <div className="itinerary-route-bar">
            <button type="button" className="route-query-btn" onClick={calculateRoutes} disabled={!plan.stops.length || Boolean(routing)}>查询路线并重算时间</button>
            {routing && <button type="button" className="text-link" onClick={() => { routeRequest.current?.abort(); setRouting(''); setNotice('路线查询已取消，已完成的查询保留。'); }}>取消查询</button>}
            <p className="note" role="status">{routing || '只根据确认的地点和地图估时推算；留空的时间不会自动补齐。'}</p>
          </div>
          {!plan.stops.length
            ? <div className="itinerary-empty"><h3>旅程，就从一点好奇开始</h3><p className="note">选用上方草案，或把喜欢的名片加入行程。</p><Link className="text-link" to="/nodes">去探索栏目</Link></div>
            : <ol className="itinerary-timeline">{result.timeline.map((item, index) => {
              const stop = item.stop, node = getNode(stop.nodeId), persona = getPersona(node.expert);
              const expanded = expandedStops.has(node.id);
              return <li key={node.id}>
                {(index === 0 || item.date !== result.timeline[index - 1].date) && <h3 className="itinerary-day">{item.date || '游览日期待填'}</h3>}
                <Leg leg={item.leg} plan={plan} />
                <article className="itinerary-stop">
                  <div className="itinerary-stop-head">
                    <span className="itinerary-order">{String(index + 1).padStart(2, '0')}</span>
                    <div className="itinerary-stop-title">
                      <Link to={`/nodes/${node.id}`}><h3>{node.name}</h3></Link>
                      <p className="note">{summarizeStopMeta(item, stop)}</p>
                    </div>
                    <div className="itinerary-stop-controls">
                      <button type="button" aria-expanded={expanded} onClick={() => toggleStop(node.id)}>{expanded ? '收起' : '编辑'}</button>
                      <button type="button" onClick={() => move(node.id, -1)} disabled={index === 0} aria-label={`上移${node.name}`}>上移</button>
                      <button type="button" onClick={() => move(node.id, 1)} disabled={index === plan.stops.length - 1} aria-label={`下移${node.name}`}>下移</button>
                      <button type="button" className="itinerary-danger-action" onClick={() => remove(node.id)} aria-label={`从行程移除${node.name}`}>移除</button>
                    </div>
                  </div>
                  {expanded && <div className="itinerary-stop-drawer">
                    <p className="itinerary-stop-summary">{node.summary}</p>
                    <div className="itinerary-stop-fields">
                      <Field id={`date-${node.id}`} label="游览日期" type="date" min={plan.date || undefined} max={plan.returnDate || undefined} value={stop.date || plan.date} onChange={(date) => updateStop(node.id, { date })} />
                      <Field id={`arrival-${node.id}`} label="指定到达（可留空）" type="time" value={stop.arrival} onChange={(arrival) => updateStop(node.id, { arrival })} />
                      <Field id={`stay-${node.id}`} label="计划停留（分钟）" type="number" min="1" max="1440" step="1" value={stop.stay} onChange={(stay) => updateStop(node.id, { stay })} />
                    </div>
                    <ItineraryPlacePicker id={`place-${node.id}`} label="实际入口 / 店铺 / 展馆" value={stop} onChange={(place) => updateStop(node.id, place)} placeholder="文化项目与食品请填写实际店铺或展馆" />
                    <details className="itinerary-stop-extra">
                      <summary>费用估算、备注与资料出处（选填）</summary>
                      <div className="itinerary-stop-notes">
                        <Field id={`cost-${node.id}`} label="全员此站自估（元）" type="number" min="0" value={stop.cost} onChange={(cost) => updateStop(node.id, { cost })} />
                        <Field id={`cost-max-${node.id}`} label="此站费用区间上限（选填）" type="number" min="0" value={stop.costMax} onChange={(costMax) => updateStop(node.id, { costMax })} />
                        <Field id={`cost-note-${node.id}`} label="费用依据（选填）" value={stop.costNote} maxLength={200} onChange={(costNote) => updateStop(node.id, { costNote })} placeholder="例如：个人预算；行前核对报价" />
                        <Field id={`note-${node.id}`} label="休息、预约与体验备注" value={stop.note} maxLength={200} onChange={(note) => updateStop(node.id, { note })} />
                      </div>
                      <div className="itinerary-stop-footer">
                        <Link className="text-link" to={`/nodes/${node.id}#guide`}>向{persona?.name || '导游'}追问</Link>
                        {node.id === 'c_ldl' && <Link className="text-link" to="/culture/dragon">先听懂大龙故事</Link>}
                        <details><summary>内容依据</summary><div>{node.introductionSources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label}</a>)}</div></details>
                      </div>
                    </details>
                  </div>}
                </article>
              </li>;
            })}</ol>}
          {plan.stops.length > 0 && <div className="itinerary-return"><Leg leg={result.legs.at(-1)} plan={plan} /><p>预计返回：<strong>{formatTime(result.returnArrival)}</strong></p></div>}
        </section>

        <section className="itinerary-block" aria-labelledby="review-title">
          <div className="itinerary-block-head"><h2 id="review-title">03 · 行前核对与天气</h2></div>
          <div className="itinerary-cost"><strong>¥{result.subtotal}</strong><span>自填费用{result.completeCosts ? '合计' : '小计 · 尚未填全'}{result.completeRanges ? `（区间 ${result.subtotal}—${result.ceilingSubtotal} 元）` : ''}<small>个人预算与停留参考，非经营方报价；路线按顺序示意。</small></span></div>
          {plan.stops.length > 0 && <div className="itinerary-route-strip" aria-label="路线顺序示意"><span>{plan.origin.place?.name || '出发地待确认'}</span>{plan.stops.map((stop) => <span key={stop.nodeId}>{getNode(stop.nodeId).name}</span>)}<span>{plan.destination.place?.name || '返程待确认'}</span></div>}
          {result.conflicts.length > 0 && <div className="itinerary-conflicts" role="status"><h3>{result.conflicts.length}项冲突需调整</h3><ul>{result.conflicts.map((conflict) => <li key={conflict}>{conflict}</li>)}</ul></div>}
          <details className="itinerary-pending"><summary>{result.pending.length}项行前待确认</summary><ul>{result.pending.map((pending) => <li key={pending}>{pending}</li>)}</ul></details>
          <div className="itinerary-weather-box">
            <div className="itinerary-route-bar">
              <button type="button" className="route-query-btn" onClick={() => checkWeather()} disabled={weatherState === '正在核对出行日预报…'}>核对出行日天气</button>
              <Link className="text-link" to="/services?service=weather">天气服务与出处</Link>
              {weatherState && <p className="note" role="status">{weatherState}</p>}
            </div>
            {weather && <p>{weather.date} · {weather.text} · {Math.round(weather.min)}—{Math.round(weather.max)}℃ <small className="note">{weather.provider} · {checkedTime(new Date(weather.fetchedAt).toISOString())}</small></p>}
            {tripDays.length > 0 && <div className="itinerary-trip-weather"><ul>{tripDays.map((day) => <li key={day.date}>{day.date} · {day.text} · {Math.round(day.min)}—{Math.round(day.max)}℃</li>)}</ul></div>}
            <label className="itinerary-choice"><input type="checkbox" checked={plan.weatherCondition === 'rain'} onChange={(event) => updatePlan({ weatherCondition: event.target.checked ? 'rain' : '' })} />按雨天情况准备备选</label>
            {rain && <div className="itinerary-rain-advice">
              <p>周园名片中有收藏展陈线索，可先向园方确认开放与室内衔接后再查交通。</p>
              <div className="itinerary-actions">
                <Link className="text-link" to="/nodes/n_zy">查看周园资料与专家</Link>
                <button type="button" className="text-link" onClick={() => loadScene('rain', '地点已换为雨天草案，原出行条件保留，请重新确认地点与路线。')}>换为雨天草案</button>
              </div>
            </div>}
          </div>
        </section>
      </div>

      <aside className="itinerary-preview" aria-label="行程总览与导出">
        <h2>随身行程总览</h2>
        <dl className="itinerary-summary-list">
          <div><dt>日期与交通</dt><dd>{validDate(plan.date) ? plan.date : '日期待定'} · {transportNames[plan.mode] || '交通未定'}</dd></div>
          <div><dt>行程安排</dt><dd>{plan.stops.length ? `${plan.stops.length} 站 · 返回 ${formatTime(result.returnArrival)}` : '尚未添加站点'}</dd></div>
          <div><dt>自估费用</dt><dd>¥{result.subtotal}{result.completeCosts ? '' : '（未填全）'}{numberValue(plan.budget) !== null ? ` / 预算 ¥${plan.budget}` : ''}</dd></div>
          <div><dt>行前核对</dt><dd className={result.conflicts.length ? 'itinerary-error' : undefined}>{result.conflicts.length ? `${result.conflicts.length} 项冲突 · ` : ''}{result.pending.length} 项待确认</dd></div>
        </dl>
        <label className="itinerary-choice"><input id="plan-export-detail" type="checkbox" checked={exportDetailed} onChange={(event) => setExportDetailed(event.target.checked)} />导出详细版（含出处与全部待确认）</label>
        <div className="itinerary-preview-actions">
          <button type="button" className="ink-button" onClick={() => setExportOpen(true)}>预览与导出随身长图</button>
          <button type="button" className="text-link" onClick={copy}>复制行程文字</button>
        </div>
      </aside>
    </div>

    {exportOpen && <OverlayDialog className="visitor-dialog--wide" title="随身行程卡" onClose={() => setExportOpen(false)}>
      <div className="itinerary-export-dialog">
        <label className="itinerary-choice"><input type="checkbox" checked={exportDetailed} onChange={(event) => setExportDetailed(event.target.checked)} />复制与图片使用详细版（包含完整出处和待确认清单）</label>
        <ItineraryExport text={preview.text} fullText={preview.fullText} detailed={exportDetailed} savedLocally={savedLocally} showTitle={false} />
      </div>
    </OverlayDialog>}

    <section className="section section--deep">
      <div className="section-inner itinerary-tail">
        <PageGuide id="itinerary-guide" title="让淮源姐陪你把这一程安排妥当" description="问天气、交通、吃住或怎样调整；已填的出行日期、交通方式与起点会随问题提供给导游。总预算不会自动当作每晚房价。" service={getTravelService('planning')} preferences={{ weatherDate: plan.date, origin: plan.origin.place?.name || plan.origin.query, destination: plan.stops[0] ? getNode(plan.stops[0].nodeId)?.name : '', mode: plan.mode }} />
        <ServiceShortcuts compact />
      </div>
    </section>
  </div>;
}
