import type { FC } from 'hono/jsx';
import { getActiveAdCode, type AdSlotKey, type AdSlotMap } from '../lib/ads';

interface AdSlotProps {
  slotKey: AdSlotKey;
  slots?: AdSlotMap;
}

/**
 * Reusable Adsterra Banner / Native ad slot.
 * - Renders NOTHING (null) when empty or disabled.
 * - Uses strict CSS containment + reserved min-height when populated to prevent layout shift (CLS)
 *   and ensure ads never cover article or navigation content.
 */
export const AdSlot: FC<AdSlotProps> = ({ slotKey, slots }) => {
  const active = getActiveAdCode(slots, slotKey);
  if (!active) {
    return null;
  }

  return (
    <aside
      class={`ad-slot ad-slot--${active.format} ad-slot--${active.ad_type}`}
      data-ad-slot={active.slot_key}
      data-ad-type={active.ad_type}
      aria-label="Advertisement"
    >
      <span class="ad-slot-label">Advertisement</span>
      <div
        class={`ad-slot-frame ad-frame--${active.format}`}
        dangerouslySetInnerHTML={{ __html: active.code }}
      />
    </aside>
  );
};
