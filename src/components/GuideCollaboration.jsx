import { collectCollaboration, taskPresentation } from '../services/guideCollaboration.js';
import { durationLabel, toolSummary } from '../services/toolSummary.js';
import { workflowStage } from '../../config/workflow.plan.js';
import './GuideCollaboration.css';

const list = value => Array.isArray(value) ? value.filter(Boolean) : [];

export function ExpertProgress({tasks}) {
  return <ul className="guide-expert-progress" aria-label="专家工具协作进度">{list(tasks).filter(task=>typeof task?.taskId==='string').map(task=>{
    const display=taskPresentation(task);
    return <li key={task.taskId} data-status={task.status}><span>{display.name}</span><span>{display.label}</span></li>;
  })}</ul>;
}

export default function GuideCollaboration({message}) {
  const {experts,groups}=message.collaboration || collectCollaboration([message]);
  const notes=list(experts),sections=list(groups),checked=toolSummary(message);
  // 只显示阶段名，不显示问题或答复原文；未知 id 不展示。
  const route=list(message.operations?.route).filter(id=>typeof id==='string'&&workflowStage(id)).map(id=>workflowStage(id).name);
  if (!notes.length && !sections.length && !checked.length && !route.length) return null;
  return <section className="guide-collaboration" aria-label="协作说明">
    <h3>协作说明</h3>
    {route.length>0&&<details className="guide-route"><summary>本次怎么走的（{route.length} 步）</summary><ol>{route.map((name,index)=><li key={`${index}-${name}`}>{name}</li>)}</ol></details>}
    {checked.length>0
      ? <details className="guide-tool-summary"><summary>本次查了什么（{checked.length} 项）</summary><ul>{checked.map(item=><li key={item.taskId} data-status={item.status}><span>{item.name}</span><span>{item.task}</span><span>{item.tools.length?item.tools.join('、'):'未调用外部工具'}</span><span>{item.statusLabel}</span>{durationLabel(item.durationMs)&&<span>{durationLabel(item.durationMs)}</span>}</li>)}</ul></details>
      : notes.length>0&&<ExpertProgress tasks={notes}/>}
    {sections.length>0&&<details><summary>参考资料</summary><div>{sections.map(group=><section key={group.id} data-source={group.id}><h4>{group.id==='reviewed'?'地方资料':group.id==='web'?'联网参考':group.title}</h4>{group.id==='web'?<p>引用的是网页记载；涉及当日运营时，以相应场所公布的信息为准。</p>:group.id!=='reviewed'&&(group.notes || [group.note]).filter(Boolean).map(note=><p key={note}>{note}</p>)}{list(group.sources).filter(source=>typeof source?.url==='string'&&source.url).map(source=><a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label}</a>)}</section>)}</div></details>}
  </section>;
}
