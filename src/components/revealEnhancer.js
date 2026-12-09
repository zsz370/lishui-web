// 全站显现增强：给页面标题与分区容器自动加滚动触发的显现类，无需逐页改结构。
let observer = null;
const seen = new WeakSet();

function ensureObserver() {
  if (observer) return observer;
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) entry.target.classList.toggle('is-visible', entry.isIntersecting);
  }, { threshold: 0.1, rootMargin: '0px 0px -8% 0px' });
  return observer;
}

// 标题用整块遮罩上移揭示（.auto-line），分区容器用子元素交错模糊淡入（.reveal）。
export function enhanceReveals(root) {
  if (!root) return;
  const io = ensureObserver();
  const nodes = [...root.querySelectorAll('main h1, main h2, .section-inner')];
  for (const node of nodes) {
    if (seen.has(node) || node.closest('dialog, .reveal, .line-reveal, .auto-line')) continue;
    seen.add(node);
    node.classList.add(node.matches('h1, h2') ? 'auto-line' : 'reveal');
    io.observe(node);
  }
}
