// 原创抽象河线：只在文化小体验页作为一处装饰母题出现，不描摹真实水系或历史纹样。
export function JourneyMark({ className = '' }) {
  return <svg className={className} viewBox="0 0 240 72" fill="none" aria-hidden="true"><path d="M8 50C40 50 34 18 70 18S104 54 144 54 188 20 232 20" stroke="currentColor" strokeWidth="2" /><path d="M8 60C40 60 34 28 70 28S104 64 144 64 188 30 232 30" stroke="currentColor" strokeWidth="1" opacity=".45" />{[[47, 28], [121, 49], [196, 28]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="currentColor" />)}</svg>;
}
