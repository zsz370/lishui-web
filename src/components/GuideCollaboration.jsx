import { collectCollaboration, taskPresentation } from '../services/guideCollaboration.js';
import './GuideCollaboration.css';

export function ExpertProgress({tasks}) {
  return <ul className="guide-expert-progress" aria-label="专家工具协作进度">{tasks.map(task=>{
    const display=taskPresentation(task);
    return <li key={task.taskId} data-status={task.status}><span>{display.name}</span><span>{display.label}</span></li>;
  })}</ul>;
}

export default function GuideCollaboration({message}) {
  const {experts,groups}=message.collaboration || collectCollaboration([message]);
  if (!experts.length && !groups.length) return null;
  return <section className="guide-collaboration" aria-label="协作说明">
    <h3>协作说明</h3>
    {experts.length>0&&<ExpertProgress tasks={experts}/>}
    {groups.length>0&&<details><summary>参考资料</summary><div>{groups.map(group=><section key={group.id} data-source={group.id}><h4>{group.id==='reviewed'?'地方资料':group.id==='web'?'联网参考':group.title}</h4>{group.id==='web'?<p>引用的是网页记载；涉及当日运营时，以相应场所公布的信息为准。</p>:group.id!=='reviewed'&&(group.notes || [group.note]).filter(Boolean).map(note=><p key={note}>{note}</p>)}{group.sources.map(source=><a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label}</a>)}</section>)}</div></details>}
  </section>;
}
