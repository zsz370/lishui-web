# 淮源姐 · anna试听 · 2026-10-10

用户指定试用沉稳女声anna。此目录为本地试听，未替换lsguide.cn线上朗读。

## 文件与用途

| 文件 | 时长 | 用途 |
|---|---|---|
| [01-welcome-standard.mp3](E:/数媒/lishui-web/reports/voice-anna-2026-10-10/01-welcome-standard.mp3) | 12.20秒 | 无额外口吻指令的anna原始欢迎语。 |
| [02-welcome-guide.mp3](E:/数媒/lishui-web/reports/voice-anna-2026-10-10/02-welcome-guide.mp3) | 13.64秒 | 同一欢迎语增加亲切、自然导游表达指令，便于比较。 |
| [03-reviewed-tour.mp3](E:/数媒/lishui-web/reports/voice-anna-2026-10-10/03-reviewed-tour.mp3) | 64.21秒 | 四条天生桥已审原答拼接，不改原文，保留传说边界，检查长段停顿。 |
| [04-place-names.mp3](E:/数媒/lishui-web/reports/voice-anna-2026-10-10/04-place-names.mp3) | 8.31秒 | 溧水、天生桥、胭脂河、无想山、石臼湖、傅家边、韩熙载、周邦彦的读音。 |
| samples.json | — | 每段正文、指令、模型、音色、证据来源、字节数、接口耗时与SHA256。 |
| verification.json | — | MP3解码、时长和音量检查结果。 |

另更新reports/huaiyuan-voice-plan-2026-10-10.md记录试音进展；网站源码、已审语料、配置密钥和线上服务未改。

## 参数与生成

模型：FunAudioLLM/CosyVoice2-0.5B。音色：FunAudioLLM/CosyVoice2-0.5B:anna。语速1.0、增益0、MP3、44100Hz。按[硅基流动官方接口说明](https://docs.siliconflow.cn/docs/api/audio-speech-post)调用，不上传任何录音或个人行程。欢迎语取自现有首页文案，连续讲解逐条引用审核通过的reviewedChunks，ID与来源见samples.json。没有调用文字模型改写。

生成脚本在gitignored的.web_review/anna-audition.mjs；密钥只从本地gitignored配置读取，在请求头使用，不写入样音目录、URL、输出或网站前端。

## 验证命令及输出

- node --env-file=config/integrations.env.local .web_review/anna-audition.mjs：四段成功生成；重复执行会跳过已生成条目。
- FFmpeg -hide_banner -i 每段MP3 -af volumedetect -f null -：四段均正常解码，时长如上，无解码错误。
- npm run test:speech：8项通过、0失败，验证现有本地朗读行为；不代表云端播放器已经接入。
- npm run build：prebuild简介覆盖29/29通过，Vite构建通过。

## 试听关注与遗留

建议先对比两段欢迎语，再听长段讲解和专名。文件格式与时长检查无法确认自然度或发音是否准确，需实际听音。尚未接入云端答复接口、欢迎语统一播放器或手机浏览器播放链路；本轮只提供试听。音色确认后，按语音方案统一欢迎语与答复朗读并完成取消、错误、动画联动和手机验收，再发布可回滚版本。
