# 手机图鉴与语音指令泄漏修复

日期：2026-10-14。已发布到 https://lsguide.cn/ ，版本 `20261014-atlas-speech-9c75858eb6`。

## 手机图鉴

原来的手机书页仍采用左右窄栏，图片放在高而窄的容器中并以 `contain` 缩放，出现明显上下空白。顶部的导游链接使用浮动布局，与三个旅程入口挤在同一行；统计信息又把图标和文字拆成两行。

现在手机书页采用横向大图、下方介绍。照片比例为 3:2，铺满图片区域，不再缩在竖栏中；重复的图片标题省略，正文标题和分类页码保留。桌面继续使用左右书页。展开阅读区也使用相同的手机图片比例。

顶部导游入口与三个旅程入口分行排列，三个入口均分一行；统计图标与文字同行，搜索框占满可用宽度。输入框保持空白，不增加占位文案。四类书页、翻页与查看完整图鉴功能继续保留。

## 欢迎介绍及回答朗读

服务端此前将一段播报口吻指令拼在每次 TTS 正文前面。旧版第一段欢迎 MP3 的转写确实包含“不用播音腔，不夸张”，且遗漏了正常欢迎词的末句。

服务端现在只把经过原有输入校验的正文传给语音供应商，不再添加口吻指令或控制标记。Anna 音色、模型、语速、播放协调、取消与安全校验保留；所有回答朗读都会使用这一修复。

三段首页欢迎音频按原文字重新生成，使用 `anna-v2-welcome-01/02/03.mp3` 新地址，避免命中旧版欢迎缓存。前端音频白名单仅更新为这三个新文件，仍拒绝外部地址及任意其他音频路径。旧版本文件保留供回滚。

## 改动文件

| 文件 | 改动 |
| --- | --- |
| `src/pages/Atlas.jsx` | 将顶部导游链接及旅程入口包在独立布局容器内。 |
| `src/pages/Atlas.css` | 手机横向照片、下方介绍、顶部统计与入口间距、全宽搜索框。 |
| `server/speech.mjs` | 移除播报指令前缀，只合成实际正文，额度按正文计量。 |
| `src/data/welcomeSpeech.js` | 三段文字不变，更新音频版本地址。 |
| `src/services/annaSpeech.js` | 更新三个欢迎音频地址的严格白名单。 |
| `scripts/speech-api.test.mjs` | 新增 8 项正文与额度回归，原测试继续校验输入、来源、限流、取消和隐私响应。 |
| `public/assets/guide/voice/anna-v2-welcome-01.mp3` | 重新生成第一段欢迎音频。 |
| `public/assets/guide/voice/anna-v2-welcome-02.mp3` | 重新生成第二段欢迎音频。 |
| `public/assets/guide/voice/anna-v2-welcome-03.mp3` | 重新生成第三段欢迎音频。 |

## 验证记录

- 基线相关测试：64 项通过。
- 新增语音回归：8 项通过；欢迎及回答正文原样进入 TTS，额度恰好用满时可播放，超额才拒绝。
- 本地及服务器 Node 20 全量：各 994/994，失败 0、跳过 0。
- `npm run build` 通过。
- 360、390、768、1440px 浏览器检查通过，均无横向溢出；手机照片横向铺满、介绍位于照片下方，桌面保持左右书页。
- 四类图鉴各检查下一页及上一页；“无想 山”搜索能把无想山排在首项；完整图鉴包含 29 项。
- 首页点击播放后三段欢迎文件全部被加载、播放结束恢复“听欢迎介绍”，字幕跟随到第三段，没有播放错误。
- 新三段欢迎、普通回答样本及真实线上语音 API 的录音均经过转写检查，没有额外播报指令。转写保留原始结果；专名可能出现同音字，未将转写结果当作知识内容。
- 线上六个页面入口、主 JS/CSS、图鉴 CSS、三段新 MP3 均与发布产物匹配；已审问答及 SSE 接口复验通过。

浏览器交互检查使用本地发布产物；线上浏览器读取超时，因此公开站点使用 HTTP 内容核验，线上语音另外使用真实 API 录音及转写验证。

## 截图与输出

- [手机顶部](atlas-mobile-header-2026-10-14.png)
- [手机图文书页](atlas-mobile-book-2026-10-14.png)
- [浏览器回归记录](atlas-speech-browser-2026-10-14.json)
- [旧录音问题复现](atlas-speech-before-audio-2026-10-14.json)
- [新录音转写检查](atlas-speech-audio-validation-2026-10-14.json)
- [线上录音转写检查](atlas-speech-origin-audio-validation-2026-10-14.json)
- [测试输出](atlas-speech-all-tests-2026-10-14.log)、[Node 20 输出](atlas-speech-node20-tests-2026-10-14.log)、[构建输出](atlas-speech-build-2026-10-14.log)
- [改动 diff](atlas-speech-diff-2026-10-14.patch)、[发布记录](atlas-speech-deployment-2026-10-14.json)、[公开资源核验](atlas-speech-public-2026-10-14.json)

语音 API 参数及转写方式参考硅基流动官方的 [语音合成说明](https://docs.siliconflow.cn/docs/userguide/capabilities/text-to-speech) 与 [语音转文本接口](https://docs.siliconflow.cn/docs/api/audio-transcriptions-post)。

已审语料正文、Agent 路由、SSE、账号存储、网站图标、导航快速切换修复、Nginx 配置和其他站点均保留。旧前端及旧服务版本已有备份，可回滚。
