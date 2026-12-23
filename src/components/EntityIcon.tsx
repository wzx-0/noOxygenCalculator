import React, { useState } from 'react';
import { EntityIconCategory, resolveEntityIcon } from '../utils/entityIcons';

interface EntityIconProps {
  category: EntityIconCategory;
  entityId: string;
  iconKey?: string;
  name: string;
  accentColor?: string;
  /** Pixel box size: 20/24 (inline tag), 28/32 (row), 36/40 (card header), 48/56 (inspector detail) */
  size?: 20 | 24 | 28 | 32 | 36 | 40 | 44 | 48 | 56;
  className?: string;
}

function CategoryGlyph({
  category,
  color,
}: {
  category: EntityIconCategory;
  color: string;
}) {
  switch (category) {
    case 'building':
      return (
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path
            d="M4 19.5h16M6 19.5V8.5L12 5l6 3.5v11"
            stroke={color}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="9.5" y="11" width="5" height="4.5" rx="0.8" stroke={color} strokeWidth="1.5" />
          <path d="M12 5v2.2" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'critter':
      return (
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <ellipse cx="12" cy="13.5" rx="6.5" ry="5" stroke={color} strokeWidth="1.8" />
          <circle cx="9.6" cy="12.6" r="1.1" fill={color} />
          <circle cx="14.4" cy="12.6" r="1.1" fill={color} />
          <path
            d="M8 9.2L6.2 6.5M16 9.2l1.8-2.7"
            stroke={color}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'plant':
      return (
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path d="M12 19.5V9" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
          <path
            d="M12 12.5C8 12.5 5.5 10 5.5 6.5c3.5 0 6.5 2 6.5 6Z"
            stroke={color}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M12 14.5c4 0 6.5-2.5 6.5-6-3.5 0-6.5 2-6.5 6Z"
            stroke={color}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'geyser':
      return (
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path
            d="M5 19.5h14l-2.5-6h-9l-2.5 6Z"
            stroke={color}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M12 13.5V6.5M9.2 10.5c0-2 1.2-3.5 2.8-4.5M14.8 10.5c0-2-1.2-3.5-2.8-4.5"
            stroke={color}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'material':
    default:
      return (
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path
            d="M12 4.5 18.5 8.2v7.6L12 19.5l-6.5-3.7V8.2L12 4.5Z"
            stroke={color}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M12 12v7.5M12 12 18.5 8.2M12 12 5.5 8.2"
            stroke={color}
            strokeWidth="1.4"
            strokeLinejoin="round"
            opacity="0.7"
          />
        </svg>
      );
  }
}

/**
 * Unified 3-platform Entity Icon component:
 * - Renders actual game/DLC/Mod PNG/WebP sprite when present in shared/icons-manifest.json
 * - Gracefully renders a domain-native geometric blueprint placeholder SVG before local sprites are extracted
 */
export const EntityIcon: React.FC<EntityIconProps> = ({
  category,
  entityId,
  iconKey,
  name,
  accentColor = 'var(--oni-oxygen)',
  size = 28,
  className = '',
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const resolved = resolveEntityIcon(category, entityId, iconKey);
  const atlasRect = resolved.atlas;
  const showImage = Boolean(resolved.url && failedUrl !== resolved.url);
  const innerSize = Math.max(1, size - 2);

  const boxStyle: React.CSSProperties = {
    width: `${size}px`,
    height: `${size}px`,
    borderColor: `${accentColor}40`,
    backgroundColor: `${accentColor}12`,
  };

  return (
    <span
      title={
        showImage
          ? name
          : `${name} · 图标占位 (${resolved.gamePrefabId || resolved.iconKey})`
      }
      style={boxStyle}
      className={`inline-flex items-center justify-center ${
        size >= 36 ? 'rounded-md' : 'rounded-sm'
      } border shrink-0 overflow-hidden select-none ${className}`}
    >
      {showImage && atlasRect ? (
        <span
          role="img"
          aria-label={name}
          className="block shrink-0"
          style={{
            width: `${innerSize}px`,
            height: `${innerSize}px`,
            backgroundImage: `url(${atlasRect.url})`,
            backgroundSize: `${(atlasRect.sheetW * innerSize) / atlasRect.w}px ${(atlasRect.sheetH * innerSize) / atlasRect.h}px`,
            backgroundPosition: `${(-atlasRect.x * innerSize) / atlasRect.w}px ${(-atlasRect.y * innerSize) / atlasRect.h}px`,
            backgroundRepeat: 'no-repeat',
          }}
        />
      ) : showImage && resolved.url ? (
        <img
          src={resolved.url}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(resolved.url)}
          className="w-full h-full object-contain p-[1px]"
        />
      ) : (
        <CategoryGlyph category={category} color={accentColor} />
      )}
    </span>
  );
};
