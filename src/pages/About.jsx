import { Link } from 'react-router-dom';
import { responsivePhotos } from '../data/responsiveMedia.js';
import { ticketQA } from '../data/ticketReference.js';
import { departmentPlans, collaborationPlan } from '../../config/agent-system.plan.js';

const steps = [
  { title: '先选一种喜欢的逛法', text: '从山水、美食、乡里故事或慢游出发，每个栏目都为你整理了几个容易上手的主题。' },
  { title: '有好奇的，就问导游', text: '山水、美食、民俗与出行，都由淮源姐回答。浏览图鉴或地点介绍后，可以带着这个主题回到同一段对话。' },
  { title: '把心动留在行程里', text: '将喜欢的地方加入行程，按自己的节奏挑选，再复制成一份随身的小清单。' },
];
export default function About() {
  const lake = responsivePhotos['/assets/catalog/lake-dongping.webp'];
  return <div className="about">
    <section className="section">
      <div className="section-inner">
        <div className="section-head">
          <p className="eyebrow">遇见美溧</p>
          <h1>把风景慢慢看，<br />把故事慢慢听。</h1>
          <p className="lead">“遇见美溧”是一份陪你认识溧水的数字导览。愿你在秦淮源头，找到适合自己的逛法，也遇见喜欢的山水与烟火。</p>
          <p><Link className="ink-button" to="/nodes">开始探索</Link></p>
        </div>
        <img className="photo photo--wide" src={lake?.src || '/assets/catalog/lake-dongping.webp'} srcSet={lake?.srcSet} sizes="(max-width: 767px) 92vw, 1184px" width={lake?.width} height={lake?.height} alt="东屏湖水面与湖畔树林" />
      </div>
    </section>

    <section className="section section--deep" aria-labelledby="about-how">
      <div className="section-inner">
        <div className="section-head"><h2 id="about-how">第一次来，可以这样逛</h2></div>
        <ol className="columns-3">{steps.map((step, index) => <li key={step.title} className="section-head">
          <p className="eyebrow">0{index + 1}</p>
          <h3>{step.title}</h3>
          <p className="lead">{step.text}</p>
        </li>)}</ol>
      </div>
    </section>

    <section className="section" aria-labelledby="about-kind-note">
      <div className="section-inner columns-2">
        <h2 id="about-kind-note">出发前的一点小提醒</h2>
        <div className="section-head">
          <p className="lead">天气、开放时间、交通与票价可能变化，出发前请留意景区及有关部门的最新公告。地方传说作为故事欣赏，具体历史与项目级别以正式资料为准。</p>
        </div>
      </div>
    </section>

    <section className="section section--deep" aria-labelledby="expert-team">
      <div className="section-inner columns-2">
        <h2 id="expert-team">幕后协作团队</h2>
        <div className="section-head">
          <p className="lead">{collaborationPlan.description}对外始终由淮源姐统一回答，专家不单独接待游客，也没有独立角色形象。</p>
          <div className="columns-2">{departmentPlans.map((expert) => <div key={expert.id} className="section-head">
            <h3>{expert.name}</h3>
            <p className="lead">{expert.intro}</p>
          </div>)}</div>
          <p className="lead">已审固定问答直接复用审核内容。动态整理为 AI 辅助生成，行程建议需确认；答案下可查看已审知识、实时工具和联网待核来源。查询失败和缺少条件会单独标记。</p>
        </div>
      </div>
    </section>

    <section className="section" aria-labelledby="ticket-reference">
      <div className="section-inner columns-2">
        <h2 id="ticket-reference">门票参考与核对范围</h2>
        <div className="section-head">
          <p className="lead">下列参考价由项目负责人于2026年10月5日提供并确认优惠范围，供比较游览方案；未连接实时售票接口，出行日价格、票种和证件条件请向景区确认。</p>
          {ticketQA.map((qa) => <details key={qa.id}><summary>{qa.q}</summary><p className="lead">{qa.a}</p></details>)}
        </div>
      </div>
    </section>

    <section className="section section--deep" aria-labelledby="data-use">
      <div className="section-inner columns-2">
        <h2 id="data-use">提问、对话与账号怎样保存</h2>
        <div className="section-head">
          <p className="lead">未登录时，最近的对话、未发送草稿和导游偏好会保存在当前浏览器的本地存储中，便于站内切换页面或刷新后继续；你可以在「历史与草稿」里删除本机对话，或使用新对话清空当前会话。浏览器禁止存储时，这些内容只保留在当前页面内存中。<strong>游客对话不会因为提问而自动上传到账号数据库。</strong></p>
          <p className="lead">登录后，第一条消息会创建一段云端对话，之后每轮问题、答复和对话状态会保存到我们的 Supabase 账号数据库；本机同时保留一份草稿副本。删除云端对话会先进入回收站，回收站中再次选择「永久删除」才会从数据库移除。个人行程草稿先保存在当前浏览器，只有点击「保存到账号」才会上传为账号行程卡；行程卡同样需要先在回收站中确认后才会永久删除。</p>
          <p className="lead">登录使用 HttpOnly 会话 Cookie，前端不保存长期令牌；登录状态最长约1小时，过期后需要重新登录。当前版本不提供邮箱找回密码，因为用户名登录不依赖真实邮箱；已登录用户可以在账号页修改密码。账号登录记录本身不提供自助注销，账号数据可由用户在行程回收站和对话回收站中逐项永久删除。</p>
          <details><summary>查看查询服务、语音与临时记录</summary>
            <p className="lead">地方检索与答复整理使用硅基流动；联网资料使用博查；天气使用和风天气；地点及路线使用高德地图；住宿条件使用飞猪；译文使用百度翻译；主动朗读使用硅基流动 CosyVoice2 的 anna 音色。模型可收到问题与相关证据，其他服务仅收到相应的查询词、地点、日期预算或待译文字；朗读文本会发送到语音服务。未配置或失败的服务会显示未完成。</p>
            <p className="lead">后端内存最多缓存100个检索问题及其向量，随进程重启清除。应用日志记录请求编号、接口、耗时、状态和取消情况，不写入问题正文。服务器日志按日轮转：应用日志保留7份归档，访问日志保留14份归档，当天记录仍可能存在。Cloudflare及其他服务商的留存以各自政策为准，本页不承诺第三方记录已被删除。请尽量用出行需求提问，无需填写身份证或账户密码。</p>
          </details>
        </div>
      </div>
    </section>

    <section className="section" aria-labelledby="culture-record">
      <div className="section-inner columns-2">
        <h2 id="culture-record">文化任务的体验记录</h2>
        <div className="section-head">
          <p className="lead">骆山大龙文化小任务只在当前浏览器保存最近一次的选项、得分和用时，不自动上传。可在文化任务页清除或主动下载；浏览器禁止存储时仍可完成并下载。得分用于回看本次选择，不作为学习效果结论。河线与停靠点图形为原创叙事示意，不是历史原物或实际水系地图。</p>
          <p><Link className="text-link" to="/culture/dragon">文化任务页</Link></p>
        </div>
      </div>
    </section>

    <section className="section section--deep" aria-labelledby="team-work">
      <div className="section-inner columns-2">
        <h2 id="team-work">团队与制作</h2>
        <div className="section-head">
          <p className="lead">队长张潘赫负责网页搭建、智能体搭建与部署上线工作；队员张晨钰负责知识库、图片资料、智能体形象与文案；陈施宇负责PPT制作和图片资料收集。团队说明本次作品由成员自行搭建，未复用旧参赛成果。</p>
          <p className="lead">制作中使用Qoder辅助资料整理、查询、代码完善与形象修缮，并使用Codex协助本轮开发与验证。数字人形象为AI生成；地方事实与项目级别以对应出处为准，人工整理及制作过程记录持续归档。</p>
          <p className="lead">淮源姐的答复支持主动朗读，在线时使用服务端合成的 anna 音色，离线演示使用设备本地中文声音；都不是团队成员或角色本人的录音。可随时停止或重播；语音不可用时仍可阅读原文。</p>
        </div>
      </div>
    </section>

    <section className="section">
      <div className="section-inner">
        <p className="note">数字人形象、语音与部分答复由 AI 辅助生成，讲解与资料仅供游览参考；已审固定问答会单独标注来源。欢迎你带着好奇来，也带着自己的故事回去。</p>
      </div>
    </section>
  </div>;
}
