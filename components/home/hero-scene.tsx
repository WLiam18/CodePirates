"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ProofSprite, type ProofSpriteId } from "./proof-sprite";

type HeroObjectConfig = {
  id: ProofSpriteId;
  size: number;
  anchor: [number, number];
  depth: number;
  rotation: number;
  blur: number;
  delay: number;
};

const objects: HeroObjectConfig[] = [
  {
    id: "tile",
    size: 180,
    anchor: [10, 21],
    depth: 1,
    rotation: -9,
    blur: 0,
    delay: -3.4,
  },
  {
    id: "buddy",
    size: 140,
    anchor: [10.4, 53],
    depth: 1,
    rotation: 2,
    blur: 0,
    delay: -5.1,
  },
  {
    id: "gauge",
    size: 130,
    anchor: [11, 84],
    depth: 0.6,
    rotation: -10,
    blur: 0,
    delay: -1.2,
  },
  {
    id: "coin",
    size: 120,
    anchor: [90, 19],
    depth: 0.6,
    rotation: 13,
    blur: 0,
    delay: -6.3,
  },
  {
    id: "bubble",
    size: 150,
    anchor: [89.4, 49],
    depth: 1,
    rotation: 10,
    blur: 0,
    delay: -2.1,
  },
  {
    id: "bug",
    size: 100,
    anchor: [90.8, 81],
    depth: 0.3,
    rotation: -16,
    blur: 1.35,
    delay: -4.5,
  },
];

function HeroObject({ object }: { object: HeroObjectConfig }) {
  const { id, size, anchor, depth, rotation, blur, delay } = object;
  return (
    <div
      className="home-object"
      data-object={id}
      style={
        {
          "--object-x": anchor[0] + "%",
          "--object-y": anchor[1] + "%",
          "--object-size": size,
          "--object-depth": depth,
          "--pointer-depth": depth === 0.6 ? 2 / 3 : depth === 0.3 ? 1 / 3 : 1,
          "--object-rotation": rotation + "deg",
          "--object-blur": blur + "px",
          "--object-delay": delay + "s",
          "--object-duration": 6 + Math.abs(delay % 4) + "s",
        } as CSSProperties
      }
    >
      <div className="home-object-drift">
        <div className="home-object-pointer">
          <div className="home-object-float">
            <ProofSprite id={id} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function HeroScene() {
  const art = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setMounted(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, []);

  useEffect(() => {
    const layer = art.current;
    if (!layer || !mounted) return;
    const pointer = matchMedia(
      "(pointer: fine) and (prefers-reduced-motion: no-preference)",
    );
    let visible = false;
    let frame = 0;
    let x = 0;
    let y = 0;
    let aimX = 0;
    let aimY = 0;
    let pending: PointerEvent | null = null;

    function render() {
      if (!layer) return;
      frame = 0;
      if (pending) {
        const { left, top, width, height } = layer.getBoundingClientRect();
        const { clientX, clientY } = pending;
        const inside =
          clientX >= left &&
          clientX <= left + width &&
          clientY >= top &&
          clientY <= top + height;
        aimX = inside ? (((clientX - left) / width) * 2 - 1) * 18 : 0;
        aimY = inside ? (((clientY - top) / height) * 2 - 1) * 18 : 0;
        pending = null;
      }
      x += (aimX - x) * 0.08;
      y += (aimY - y) * 0.08;
      layer.style.setProperty("--pointer-x", x.toFixed(2) + "px");
      layer.style.setProperty("--pointer-y", y.toFixed(2) + "px");
      if (Math.abs(x - aimX) + Math.abs(y - aimY) > 0.08) schedule();
    }

    function schedule() {
      if (!frame && visible && !document.hidden && pointer.matches) {
        frame = requestAnimationFrame(render);
      }
    }

    function reset() {
      cancelAnimationFrame(frame);
      frame = x = y = aimX = aimY = 0;
      pending = null;
      layer?.style.removeProperty("--pointer-x");
      layer?.style.removeProperty("--pointer-y");
    }

    function showMotion() {
      if (!layer) return;
      layer.toggleAttribute("data-playing", visible && !document.hidden);
      if (!visible || document.hidden || !pointer.matches) reset();
    }

    function move(event: PointerEvent) {
      if (
        !visible ||
        document.hidden ||
        !pointer.matches ||
        event.pointerType !== "mouse" ||
        window.scrollY > 24
      )
        return;
      pending = event;
      schedule();
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      showMotion();
    });
    observer.observe(layer);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerout", leaveWindow);
    window.addEventListener("scroll", endPointerMotion, { passive: true });
    document.addEventListener("visibilitychange", showMotion);
    pointer.addEventListener("change", showMotion);

    function leaveWindow(event: PointerEvent) {
      if (event.relatedTarget === null) reset();
    }

    function endPointerMotion() {
      if (window.scrollY > 24 && (frame || x || y)) reset();
    }

    return () => {
      reset();
      observer.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerout", leaveWindow);
      window.removeEventListener("scroll", endPointerMotion);
      document.removeEventListener("visibilitychange", showMotion);
      pointer.removeEventListener("change", showMotion);
    };
  }, [mounted]);

  return (
    <div
      className="home-hero-art"
      ref={art}
      aria-hidden="true"
      data-mounted={mounted || undefined}
    >
      {mounted &&
        objects.map((object) => <HeroObject object={object} key={object.id} />)}
    </div>
  );
}
