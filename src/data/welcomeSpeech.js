export const welcomeLines = [
  '你好，欢迎来到溧水！我是淮源姐，很高兴陪你走这一程。',
  '想先看山水，还是尝尝当地滋味？从你喜欢的地方开始，咱们慢慢逛。',
  '游玩之外，住宿、天气和交通也可以问我。把喜欢的地方加入行程，咱们一起安排。',
];
export const welcomeSpeech = welcomeLines.map((text, index) => ({ text, url: `/assets/guide/voice/anna-v2-welcome-${String(index + 1).padStart(2, '0')}.mp3` }));
