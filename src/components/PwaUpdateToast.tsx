import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export function PwaUpdateToast() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const updateFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (import.meta.env.MODE === 'test') return;
    const updateSW = registerSW({
      immediate: false,
      onNeedRefresh() {
        setUpdateAvailable(true);
      },
    });
    updateFnRef.current = updateSW;
  }, []);

  if (!updateAvailable) return null;

  return (
    <div className="toast-banner pwa-update-toast" role="status" data-testid="pwa-update-toast">
      <span>New version ready (saved game will be preserved).</span>
      <button
        type="button"
        className="btn-primary btn-sm"
        onClick={() => {
          void updateFnRef.current?.(true);
        }}
      >
        Update Now
      </button>
      <button
        type="button"
        className="btn-ghost btn-sm"
        onClick={() => setUpdateAvailable(false)}
      >
        Later
      </button>
    </div>
  );
}
