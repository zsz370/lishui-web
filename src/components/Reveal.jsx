import { useEffect, useRef, useState } from 'react';

// 滚动触发：每次进入视口都播放一次，离开后复位，下次进入再播。
export function useReveal() {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') { setVisible(true); return undefined; }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.1, rootMargin: '0px 0px -8% 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, visible];
}

// 区块显现：直接子元素按顺序交错，模糊淡入并上移。
export function Reveal({ as: Tag = 'div', className = '', children, ...rest }) {
  const [ref, visible] = useReveal();
  return <Tag ref={ref} className={`${className} reveal${visible ? ' is-visible' : ''}`.trim()} {...rest}>{children}</Tag>;
}

// 标题按行揭示：每一行从遮罩下方滑出。
export function RevealLines({ as: Tag = 'h2', className = '', lines, ...rest }) {
  const [ref, visible] = useReveal();
  return <Tag ref={ref} className={`${className} line-reveal${visible ? ' is-visible' : ''}`.trim()} {...rest}>
    {lines.map((line, index) => <span className="line" key={line}><span className="line-inner" style={{ transitionDelay: `${index * 130}ms` }}>{line}</span></span>)}
  </Tag>;
}
