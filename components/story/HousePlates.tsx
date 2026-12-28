"use client";

import type { MutableRefObject } from "react";

interface HousePlateRefs {
  sky: MutableRefObject<HTMLDivElement | null>;
  treeline: MutableRefObject<HTMLDivElement | null>;
  field: MutableRefObject<HTMLDivElement | null>;
  tree: MutableRefObject<HTMLDivElement | null>;
  fence: MutableRefObject<HTMLDivElement | null>;
  house: MutableRefObject<HTMLDivElement | null>;
  windowsLit: MutableRefObject<HTMLDivElement | null>;
  windowsBlowout: MutableRefObject<HTMLDivElement | null>;
  lantern: MutableRefObject<HTMLDivElement | null>;
}

interface HousePlatesProps {
  refs: HousePlateRefs;
  doorOrigin: { x: number; y: number };
  onLoadError: () => void;
}

function PlateImg({
  name,
  className,
  onError
}: {
  name: string;
  className?: string;
  onError: () => void;
}) {
  return (
    <picture className="bh-plate-pic">
      <source
        media="(max-width: 767px)"
        srcSet={`/story/house/${name}-mobile.webp`}
        width={1200}
        height={1500}
      />
      <img
        src={`/story/house/${name}.webp`}
        alt=""
        width={2400}
        height={1200}
        decoding="async"
        className={`bh-plate-img ${className ?? ""}`}
        onError={onError}
      />
    </picture>
  );
}

/**
 * 9 original layered monochrome cottage WebP plates with independent parallax layers.
 * Automatically switches to 1200x1500 mobile plates below 768px and preserves exact aspect ratios.
 */
export function HousePlates({ refs, doorOrigin, onLoadError }: HousePlatesProps) {
  return (
    <div className="bh-plates-root" aria-hidden="true">
      <div ref={refs.sky} className="bh-plate-layer z-sky">
        <PlateImg name="sky" onError={onLoadError} />
      </div>
      <div ref={refs.treeline} className="bh-plate-layer z-treeline">
        <PlateImg name="treeline-and-fog" onError={onLoadError} />
      </div>
      <div ref={refs.field} className="bh-plate-layer z-field">
        <PlateImg name="field" onError={onLoadError} />
      </div>
      <div
        ref={refs.house}
        className="bh-plate-layer z-house"
        style={{ transformOrigin: `${(doorOrigin.x * 100).toFixed(2)}% ${(doorOrigin.y * 100).toFixed(2)}%` }}
      >
        <div ref={refs.tree} className="bh-plate-sub">
          <PlateImg name="tree" onError={onLoadError} />
        </div>
        <div ref={refs.fence} className="bh-plate-sub">
          <PlateImg name="fence" onError={onLoadError} />
        </div>
        <div className="bh-plate-sub">
          <PlateImg name="house-body" onError={onLoadError} />
        </div>
        <div ref={refs.windowsLit} className="bh-plate-sub bh-plate-win-lit">
          <PlateImg name="windows-lit" onError={onLoadError} />
        </div>
        <div ref={refs.windowsBlowout} className="bh-plate-sub bh-plate-win-blow">
          <PlateImg name="windows-blowout" onError={onLoadError} />
        </div>
        <div ref={refs.lantern} className="bh-plate-sub bh-plate-lantern">
          <PlateImg name="porch-lantern" onError={onLoadError} />
        </div>
      </div>
    </div>
  );
}
