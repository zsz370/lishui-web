import { Link } from 'react-router-dom';
import Photo from './Photo.jsx';
import { nodePhotos } from '../data/nodeMedia.js';

// 画册式分栏：左图右文，一组一行。样式见 src/pages/Nodes.css。
export default function NodeCard({ node, to = `/nodes/${node.id}`, action }) {
  return (
    <article className="node-card columns-2">
      <Link to={to}>
        <Photo className="photo" src={nodePhotos[node.id]} alt={node.name} sizes="(max-width: 767px) 92vw, 560px" />
      </Link>
      <div className="node-card-copy">
        <p className="eyebrow">{node.cat}</p>
        <h3><Link to={to}>{node.name}</Link></h3>
        <p className="lead">{node.summary}</p>
        {action}
      </div>
    </article>
  );
}
