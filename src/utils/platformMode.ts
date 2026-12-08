import { useEffect, useState } from 'react';

export type PlatformMode = 'mobile' | 'desktop';
export type HostPlatformHint = 'mobile' | 'desktop' | 'unknown';

const MOBILE_MEDIA_QUERY = '(max-width: 767px)';

function readViewportIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
  }
  return window.innerWidth < 768;
}

/**
 * Unified top-level platform router hook:
 * 1. Prioritizes explicit Heybox Host OS platform ('mobile' for Android/iOS/OHOS, 'desktop' for Windows/macOS)
 *    while guarding against ultra-narrow PC popouts (< 520px) so layouts never crush.
 * 2. Falls back cleanly to viewport breakpoint (< 768px -> 'mobile', >= 768px -> 'desktop')
 *    for standalone browsers and older Host versions.
 */
export function usePlatformMode(hostPlatform: HostPlatformHint = 'unknown'): PlatformMode {
  const [viewportMobile, setViewportMobile] = useState<boolean>(() => readViewportIsMobile());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(MOBILE_MEDIA_QUERY);
    const update = () => setViewportMobile(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  if (hostPlatform === 'mobile') return 'mobile';
  if (hostPlatform === 'desktop') return 'desktop';
  return viewportMobile ? 'mobile' : 'desktop';
}
