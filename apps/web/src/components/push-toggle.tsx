'use client';

import { useEffect, useState } from 'react';
import { disablePush, enablePush, getPushState, type PushState } from '@/lib/push';
import { GhostButton } from './ui';

const HINT: Partial<Record<PushState, string>> = {
  unsupported:
    'Trình duyệt này chưa hỗ trợ thông báo. Trên iPhone: bấm Chia sẻ → "Thêm vào MH chính", rồi mở app từ màn hình chính.',
  'server-off': 'Máy chủ chưa bật thông báo đẩy (thiếu VAPID key, xem README).',
  denied: 'Bạn đã chặn thông báo. Mở cài đặt trang web của trình duyệt để cho phép lại.',
};

/**
 * Nút bật/tắt thông báo đẩy cho thiết bị hiện tại.
 * quiet: không hiện gợi ý khi chưa dùng được (dành cho khách, khỏi rối mắt).
 */
export function PushToggle({
  label = 'Bật thông báo',
  quiet = false,
}: {
  label?: string;
  quiet?: boolean;
}) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getPushState()
      .then(setState)
      .catch(() => setState('unsupported'));
  }, []);

  if (!state) return null;

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      setState(state === 'on' ? await disablePush() : await enablePush());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không bật được thông báo');
    } finally {
      setBusy(false);
    }
  }

  if (state === 'on' || state === 'off') {
    return (
      <div className="flex flex-col items-start gap-1">
        <GhostButton onClick={toggle} disabled={busy}>
          {state === 'on' ? '🔔 Thông báo: đang bật' : `🔕 ${label}`}
        </GhostButton>
        {error && <p className="text-xs text-rose-400">{error}</p>}
      </div>
    );
  }
  if (quiet && state !== 'denied') return null;
  return <p className="text-xs text-slate-500">{HINT[state]}</p>;
}
