import { Link } from 'react-router-dom';
import { guideLink, host } from '../data/personas.js';
import GuideAvatar from './GuideAvatar.jsx';

// 页面内的提问区：一句标题、一句说明、可选的两个问题入口，角色无边框无背景。
export default function PageGuide({ id, title, description, node, service, prompts, preferences }) {
  const link = (question) => guideLink({ nodeId: node?.id, serviceId: service?.id, question });
  return <section id={id} className="page-guide">
    <div className="page-guide-copy">
      <p className="eyebrow">问淮源姐</p>
      <h2>{title || '有疑问，直接问淮源姐'}</h2>
      <p className="lead">{description || '把感兴趣的地方和出行需求告诉我，我们接着聊。'}</p>
      {prompts?.length > 0 && <ul className="page-guide-prompts">{prompts.slice(0, 2).map(question => <li key={question}><Link className="text-link" state={{ preferences }} to={link(question)}>{question}</Link></li>)}</ul>}
      <Link className="text-link" state={{ preferences }} to={link()}>问淮源姐</Link>
    </div>
    <GuideAvatar persona={host} />
  </section>;
}
