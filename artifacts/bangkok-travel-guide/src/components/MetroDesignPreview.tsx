import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import suppliedTransitGuide from "../../../../attached_assets/bangkok_transit_guide_1792942484899.html?raw";
import "./MetroDesignPreview.css";

type MetroDesignPreviewProps = {
  currentTimetable: ReactNode;
};

const resizeBridge = `
<script>
(() => {
  const reportHeight = () => {
    const height = Math.max(
      document.documentElement.scrollHeight,
      document.body ? document.body.scrollHeight : 0
    );
    parent.postMessage({ type: "metro-design-preview-resize", height }, "*");
  };
  window.addEventListener("load", reportHeight);
  if ("ResizeObserver" in window) {
    new ResizeObserver(reportHeight).observe(document.documentElement);
  }
  setTimeout(reportHeight, 100);
  setTimeout(reportHeight, 800);
})();
</script>
`;

function removeSectionById(html: string, id: string) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return html.replace(
    new RegExp(`<section\\b(?=[^>]*\\bid=["']${escapedId}["'])[^>]*>[\\s\\S]*?<\\/section>`, "i"),
    "",
  );
}

function buildCleanPreview(html: string) {
  let cleaned = html
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/i, "")
    .replace(/<a\b(?=[^>]*href="#(?:calculator|live-board)")[\s\S]*?<\/a>/gi, "")
    .replace(/<span class="bg-emerald-100 text-emerald-800 font-semibold px-2 py-0\.5 rounded-full ml-1">Live Guide<\/span>/i, '<span class="text-xs text-slate-500 ml-1">Transit overview</span>')
    .replace(/<span>Updated 2026 Tourist & Resident Guide<\/span>/i, "<span>Bangkok rail overview</span>")
    .replace(
      /Bangkok's transit is fast and efficient but split across multiple independent operators\. Master the BTS Skytrain, MRT Metro, and Airport Rail Link with our interactive fare calculator and live departure schedules\./i,
      "Bangkok rail services are operated by separate systems. Use the current timetable view above to check the schedules available in this guide.",
    )
    .replace(
      /<!-- JAVASCRIPT LOGIC -->[\s\S]*?<script>[\s\S]*?<\/script>/i,
      `<!-- Preview-only FAQ interactions -->
      <script>
        document.addEventListener("DOMContentLoaded", () => {
          document.querySelectorAll(".faq-toggle").forEach((button) => {
            button.addEventListener("click", () => {
              const content = button.nextElementSibling;
              const icon = button.querySelector(".fa-chevron-down");
              content?.classList.toggle("hidden");
              icon?.classList.toggle("rotate-180");
            });
          });
        });
      </script>`,
    );

  const keyTakeawaysStart = cleaned.indexOf("<!-- Key Takeaway Badges -->");
  const quickTipStart = cleaned.indexOf("<!-- Right Quick Tip Box -->", keyTakeawaysStart);
  if (keyTakeawaysStart >= 0 && quickTipStart > keyTakeawaysStart) {
    const leftColumnClosingTag = cleaned.lastIndexOf("</div>", quickTipStart);
    if (leftColumnClosingTag >= keyTakeawaysStart) {
      cleaned = `${cleaned.slice(0, keyTakeawaysStart)}${cleaned.slice(leftColumnClosingTag)}`;
    }
  }

  cleaned = cleaned
    .replace(
      /<span class="bg-white\/20 backdrop-blur-sm text-white text-xs px-2 py-0\.5 rounded-full font-semibold">[\s\S]*?<\/span>/gi,
      "",
    )
    .replace(
      /<div class="p-5 pt-0 border-t border-slate-100 bg-slate-50\/50">\s*<div class="flex justify-between items-center text-xs text-slate-500 mt-3">[\s\S]*?<\/div>\s*<\/div>/gi,
      "",
    );

  cleaned = removeSectionById(cleaned, "calculator");
  cleaned = removeSectionById(cleaned, "live-board");

  return cleaned.replace(/<\/body>/i, `${resizeBridge}</body>`);
}

export function MetroDesignPreview({ currentTimetable }: MetroDesignPreviewProps) {
  const [showCurrentTimetable, setShowCurrentTimetable] = useState(false);
  const [frameHeight, setFrameHeight] = useState(900);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const previewDocument = useMemo(() => buildCleanPreview(suppliedTransitGuide), []);

  useEffect(() => {
    const handleResizeMessage = (event: MessageEvent<unknown>) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      if (
        typeof event.data !== "object"
        || event.data === null
        || !("type" in event.data)
        || event.data.type !== "metro-design-preview-resize"
        || !("height" in event.data)
        || typeof event.data.height !== "number"
        || !Number.isFinite(event.data.height)
      ) return;

      setFrameHeight(Math.min(16_000, Math.max(720, Math.ceil(event.data.height))));
    };

    window.addEventListener("message", handleResizeMessage);
    return () => window.removeEventListener("message", handleResizeMessage);
  }, []);

  return (
    <section className="metro-design-preview" aria-label="Metro page redesign preview">
      <div className="metro-design-preview__toolbar">
        <div className="metro-design-preview__copy">
          <span className="metro-design-preview__badge">Preview only</span>
          <p>
            The sample calculator and simulated arrival board have been removed. The supplied
            HTML contains no official map graphic; operator overview cards remain. Timetable data
            is unchanged in the other tab.
          </p>
        </div>
        <div className="metro-design-preview__tabs" role="group" aria-label="Metro page view">
          <button
            type="button"
            className={!showCurrentTimetable ? "is-active" : ""}
            aria-pressed={!showCurrentTimetable}
            onClick={() => setShowCurrentTimetable(false)}
          >
            Design preview
          </button>
          <button
            type="button"
            className={showCurrentTimetable ? "is-active" : ""}
            aria-pressed={showCurrentTimetable}
            onClick={() => setShowCurrentTimetable(true)}
          >
            Current timetable
          </button>
        </div>
      </div>

      {showCurrentTimetable ? currentTimetable : (
        <iframe
          ref={frameRef}
          className="metro-design-preview__frame"
          title="Preview of the supplied Bangkok transit guide HTML"
          srcDoc={previewDocument}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          loading="lazy"
          style={{ height: `${frameHeight}px` }}
        />
      )}
    </section>
  );
}
