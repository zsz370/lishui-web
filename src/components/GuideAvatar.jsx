import GuideMedia from './GuideMedia.jsx';
export default function GuideAvatar({ persona, className = '', animate = true }) {
  if (!persona) return null;
  return <span className={`guide-avatar ${className}`}>
    <GuideMedia persona={persona} animate={animate} />
  </span>;
}
