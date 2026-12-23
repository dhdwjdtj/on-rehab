// 한국어 음성 안내(브라우저 내장 음성 합성). 음성이 없는 기기에서는 조용히 넘어간다.
const synth = globalThis.speechSynthesis;
const ONES = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'];
const TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
export const countKo = (n) => (n > 0 && n < 100 ? TENS[Math.floor(n / 10)] + ONES[n % 10] : String(n));

export class Speaker {
  constructor(enabled) { this.enabled = enabled; this.last = new Map(); }
  /** urgent면 말하던 것을 끊고 바로 말한다. key가 같으면 gap(ms) 안에는 반복하지 않는다. */
  say(text, { urgent = false, key = text, gap = 0 } = {}) {
    if (!this.enabled || !synth) return;
    const now = performance.now();
    if (gap && now - (this.last.get(key) ?? -Infinity) < gap) return;
    if (!urgent && synth.speaking) return;
    this.last.set(key, now);
    if (urgent) synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR'; u.rate = 0.95;
    const v = synth.getVoices().find((x) => x.lang.replace('_', '-').startsWith('ko')); if (v) u.voice = v;
    synth.speak(u);
  }
  stop() { synth?.cancel(); }
}
