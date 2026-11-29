import './RegistrationLinks.css';

export default function RegistrationLinks({ className = '' }) {
  return <div className={'registration-links' + (className ? ' ' + className : '')}>
    <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">苏ICP备2026032900号-2</a>
    <a href="https://beian.mps.gov.cn/#/query/webSearch?code=32011302323448" target="_blank" rel="noopener noreferrer">
      <img src="/assets/registration/police-badge.png" width="20" height="20" alt="" />
      苏公网安备32011302323448号
    </a>
  </div>;
}
