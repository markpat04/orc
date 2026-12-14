import { useEffect, useRef } from "react";
import type { StageProps } from "./Stage";
import type { SectionId } from "./score";

type Props = StageProps & {
  onReady: (counts?: Partial<Record<SectionId, number>>) => void;
  onError: () => void;
};

/** UI, camera and audio remain on their own threads while Blender geometry renders offscreen. */
export default function Stage3D(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute(
      "aria-label",
      "A three-dimensional floating castle orchestra with seated musicians and a silver-haired conductor following your arms.",
    );
    container.appendChild(canvas);
    if (!canvas.transferControlToOffscreen) {
      latest.current.onError();
      canvas.remove();
      return;
    }
    let worker: Worker;
    try {
      worker = new Worker(new URL("./scene.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      latest.current.onError();
      canvas.remove();
      return;
    }
    let disposed = false,
      frame = 0,
      previousStamp = "";
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const state = () => {
      const value = latest.current;
      return {
        playing: value.playing,
        beat: value.beat,
        dynamics: value.dynamics,
        activeSections: value.activeSections,
        soundingSections: value.soundingSections,
        selectedSection: value.selectedSection,
        fullOrchestra: value.fullOrchestra,
        layout: value.layout,
        bodyLandmarks: value.bodyLandmarks,
        imageAspectRatio: value.imageAspectRatio,
        tracking: value.liveTracking?.current,
      };
    };
    const failed = () => {
      if (!disposed) latest.current.onError();
    };
    const timeout = window.setTimeout(failed, 45000);
    worker.onerror = failed;
    worker.onmessageerror = failed;
    worker.onmessage = (event) => {
      if (disposed) return;
      const data = event.data;
      if (data.type === "error") failed();
      if (data.type === "ready" || data.type === "stats") {
        for (const [key, value] of Object.entries(data.stats ?? {}))
          container.dataset[key] = String(value);
        if (data.type === "ready") {
          clearTimeout(timeout);
          latest.current.onReady(data.counts);
        }
      }
      if (data.type === "select") latest.current.onSelect(data.section);
    };
    const offscreen = canvas.transferControlToOffscreen();
    worker.postMessage(
      {
        type: "init",
        canvas: offscreen,
        width: container.clientWidth || 640,
        height: container.clientHeight || 480,
        pixelRatio: devicePixelRatio || 1,
        reducedMotion: reduced.matches,
        base: new URL(import.meta.env.BASE_URL, location.href).href,
        state: state(),
      },
      [offscreen],
    );
    const resize = new ResizeObserver(() =>
      worker.postMessage({
        type: "resize",
        width: container.clientWidth,
        height: container.clientHeight,
      }),
    );
    resize.observe(container);
    const visibility = () =>
      worker.postMessage({ type: "hidden", hidden: document.hidden });
    document.addEventListener("visibilitychange", visibility);
    const shutdown = () => {
      if (disposed) return;
      disposed = true;
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      resize.disconnect();
      worker.postMessage({ type: "dispose" });
      window.setTimeout(() => worker.terminate(), 100);
    };
    window.addEventListener("pagehide", shutdown);
    const pump = () => {
      if (disposed) return;
      frame = requestAnimationFrame(pump);
      const value = state();
      const stamp = [
        value.tracking?.time,
        value.beat,
        value.playing,
        value.fullOrchestra,
        value.selectedSection,
        value.layout,
        Object.values(value.activeSections).join(""),
      ].join("/");
      if (stamp !== previousStamp) {
        previousStamp = stamp;
        worker.postMessage({ type: "state", state: value });
      }
    };
    pump();
    let start = { x: 0, y: 0 },
      last = { x: 0, y: 0 },
      dragging = false;
    const down = (event: PointerEvent) => {
      start = last = { x: event.clientX, y: event.clientY };
      dragging = true;
      canvas.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!dragging) return;
      worker.postMessage({
        type: "orbit",
        dx: event.clientX - last.x,
        dy: event.clientY - last.y,
      });
      last = { x: event.clientX, y: event.clientY };
    };
    const up = (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5) {
        const bounds = canvas.getBoundingClientRect();
        worker.postMessage({
          type: "pick",
          x: ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
          y: (-(event.clientY - bounds.top) / bounds.height) * 2 + 1,
        });
      }
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      worker.postMessage({ type: "orbit", dx: 0, dy: 0, zoom: event.deltaY });
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => {
      shutdown();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", shutdown);
      canvas.remove();
    };
  }, []);
  return (
    <div
      ref={host}
      className="orc-stage-three"
      data-loaded="false"
      aria-label="Interactive3D orchestra. Drag to look around."
    />
  );
}
