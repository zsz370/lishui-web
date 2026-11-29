# 淮源姐anna语音接入 · 2026-10-11

用户试听后认可anna并授权推进。本批统一首页欢迎语与在线答复的音色，保留现有页面设计、文字模型、已审问答与聊天SSE安全规则。

## 改动文件

| 文件 | 改动与行为 |
|---|---|
| server/speech.mjs | 固定硅基流动CosyVoice2 anna与亲切导游表达；校验朗读文本，限制音频大小、超时、并发与每日字节额度，传递取消；不跨用户缓存音频。 |
| server/index.mjs | 在现有来源、方法、JSON、长度、限流与全局并发链后新增POST /api/speech；返回private/no-store的MP3，保持已有接口与SSE规则。 |
| config/speech.env.example | 无密钥配置示例；默认复用服务端已有硅基流动密钥，音色与供应商不由客户端选择。 |
| src/services/annaSpeech.js | 欢迎语与答复共用播放器；点击解锁、按段播放并预取、互斥播放，取消旧请求、忽略迟到事件并释放Blob；只在真实playing期间驱动讲话。 |
| src/services/speechText.js | 仅朗读层去除Markdown、URL、引用及音频控制标记；保留完整语句、传说边界与动态提醒，不改显示正文；首段最多160字符、后续最多320字符。 |
| src/services/answerSpeech.js | 在线采用anna播放器；离线仍可使用明确标注的设备本地中文朗读。 |
| src/data/welcomeSpeech.js | 集中三段现有欢迎文案与预生成音频路径，文案不变。 |
| src/components/WelcomeGuide.jsx | 移除重复设备TTS逻辑，统一anna播放，字幕按真实段落推进；停止、结束、换页与账号变化取消播放。 |
| src/components/ChatPanel.jsx | 增加准备语音状态、账号变化取消，以及朗读文字用于语音合成的简短提示；不朗读未完成或尚未校验的草稿。 |
| public/assets/guide/voice/anna-v1-welcome-01.mp3 | 第一段欢迎语，预生成anna音频。 |
| public/assets/guide/voice/anna-v1-welcome-02.mp3 | 第二段欢迎语，预生成anna音频。 |
| public/assets/guide/voice/anna-v1-welcome-03.mp3 | 第三段欢迎语，预生成anna音频。 |
| public/assets/guide/voice/silence.wav | 80ms无语音PCM，用于用户点击时解锁同一音频元素的异步播放。 |
| scripts/anna-speech.test.mjs | 17项在线播放、段落、预取、停止、迟到响应、资源清理、错误、真实动画与文本完整性测试。 |
| scripts/speech-api.test.mjs | 14项固定端点/音色、凭据、文本与音频校验、取消、超时、额度、HTTP安全与日志测试。 |
| scripts/answer-speech.test.mjs、scripts/batch3-usability.test.mjs | 原设备朗读测试显式选择离线local模式，保留原行为验证。 |
| scripts/route-quality.test.mjs | 固定2026-10-10入住日期已过期；改为上海今天之后的日期，不改生产日期校验。 |
| scripts/build-offline-demo.mjs | 更新离线包说明：欢迎语是anna，动态答复明确标注设备朗读。 |
| package.json | test:speech增加两套语音测试；无新依赖、无新构建步骤。 |
| README.md | 更新现行语音方式、服务端配置、私有音频与离线边界。 |

生成与部署辅助脚本在gitignored的.web_review下，不进入生产静态文件。

## 验证命令与结果

- 基线node --test scripts/*.test.mjs：454/454通过。
- npm run test:speech：39/39通过，包括原8项离线语音测试和31项新增测试。
- node --test scripts/*.test.mjs：485/485通过，0失败/跳过/取消。
- npm run build：prebuild简介覆盖29/29通过，Vite生产构建通过。
- npm run demo:offline:build：97个文件，约15.4MB，包含三段欢迎音频与静音解锁文件。
- source hash guard：server/core.mjs、server/chat.mjs、文字模型配置、已审语料与索引不变；来源、数字、引用、注入、传说校验及SSE协议保留。

浏览器记录见anna-local-browser-2026-10-11.json：欢迎语真实播放推进至第二/第三段，结束/手停恢复站立；答复及detailSections正常朗读；393px下页面宽度未超出视口。首段等待时间为单次样本，非稳定时延保证。浏览器自动化只验证Chromium播放事件与手机宽度，不等于已在真实iOS、微信或厂商浏览器逐台验收。

## 隐私与运行边界

线上只有anna发言。供应商端点/模型/音色固定，密钥仅请求头使用。动态音频响应private/no-store，未写入服务器公共目录、数据库或跨用户缓存；客户端只预取下一段，停止、换页或账号变化释放资源。首页固定欢迎语可缓存和离线播放。

仅用户主动点击朗读后进行合成；传给供应商的是当前答复的朗读文本，不附带账号、历史对话或额外个人字段。长正文超过12000字符会明确提示分段阅读，不静默截断。云端故障提示重试并保留文字，不静默改成设备的另一种声音。

进程内每日额度默认600000 UTF-8字节，包含固定表达指令；请求发出即计入，包括失败/取消。额度在上海日期变更或进程重启时重置，是应用额度限制，不是供应商账单的费用保证。可通过服务端配置调整，供应商账单另行核对。

## 发布与遗留

已发布至lsguide.cn，版本20261011-anna-d6be6ec9a9。服务器Node20.20.2全量485/485通过，17项源站页面/资源HTTP200；95个发布静态文件哈希核对通过。源站POST /api/speech返回109948字节MP3，约837ms（单次短欢迎样本），Content-Type=audio/mpeg、X-Voice=anna、Cache-Control=private, no-store正确。源站语音另存anna-origin-smoke-2026-10-11.mp3，完整发布回执见anna-deployment-2026-10-11.json。

发布后浏览器通过SSH源站代理检查393px宽度：已审天生桥答复真实播放、讲话形象与“正在朗读”状态正常；导航到首页恢复站立；首页欢迎语再次真实播放并推进至第三段。记录见anna-origin-browser-2026-10-11.json，截图anna-origin-mobile-2026-10-11.png。手机布局没有横向溢出。

原127条语料与知识索引哈希未改变，文字模型仍为Qwen/Qwen3.5-35B-A3B。Nginx配置、cyberemotionlab.cn的532个文件与进程、3000端口，以及原私密配置逐项核对不变。保留上一版本20261010-introduction-fix-7f17a5d44b；回滚备份/var/backups/lishui-guide/20261011-anna-d6be6ec9a9内保存原静态站与API unit，可恢复原服务工作目录后重启同一API服务。没有修改Nginx/Cloudflare设置。

两次预发布辅助脚本检查曾发现打包清单遗漏package.json及发布检查脚本缩进错误，均在发布前修正；旧站在这两次失败中未切换，最终服务器全套测试及源站验证通过才发布。

仍需真实手机长期反馈地名读音、长段停顿与弱网体验。语音接口失败不影响文字答复。此前多景点文字生成的偶发未完成属于独立问题，本批保持文字模型及其证据校验不变。
