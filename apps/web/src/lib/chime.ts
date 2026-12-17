'use client';

/**
 * Chuông báo đơn mới, tự tạo bằng Web Audio (không cần file âm thanh).
 * Trình duyệt chỉ cho phát tiếng sau khi người dùng chạm vào trang ít nhất một lần,
 * nên cần gọi unlockChime() trong một sự kiện bấm/chạm.
 */
let ctx: AudioContext | null = null;

export function unlockChime(): boolean {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return true;
  } catch {
    return false;
  }
}

export const chimeReady = () => ctx?.state === 'running';

/** Ba tiếng "ting" ngắn, đủ to để nghe trong bếp */
export function playChime() {
  if (!ctx || ctx.state !== 'running') return;
  const notes = [880, 1175, 1568];
  notes.forEach((freq, i) => {
    const t = ctx!.currentTime + i * 0.18;
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.6, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  });
  navigator.vibrate?.([200, 100, 200]);
}
