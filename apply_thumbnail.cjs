const { execSync } = require("child_process");
const fs = require("fs");
const baseDir = "D:/WWW/ppt_pro";
const relPath = "src/app/projects/[id]/editor/ui.tsx";
const path = baseDir + "/" + relPath;
let content = execSync("git show HEAD:" + relPath, { cwd: baseDir, encoding: "utf8", maxBuffer: 3 * 1024 * 1024 });

// Step 1: Add SlideThumbnail component before SlidePreview
const slideThumbnailCode = `
function SlideThumbnail({ slide, isActive, onClick }: { slide: Slide; isActive: boolean; onClick: () => void }) {
  const sw = 266.66, sh = 150;
  const scaleX = (x: number) => (x / 13.333) * sw;
  const scaleY = (y: number) => (y / 7.5) * sh;
  const scaleW = (w: number) => (w / 13.333) * sw;
  const scaleH = (h: number) => (h / 7.5) * sh;

  return (
    <button
      className={"slide-thumb" + (isActive ? " slide-thumb-active" : "")}
      data-testid="slide-thumbnail"
      type="button"
      onClick={onClick}
      style={{
        display: "block",
        width: "100%",
        padding: 0,
        border: isActive ? "2px solid #2563eb" : "2px solid #e5e7eb",
        borderRadius: 6,
        overflow: "hidden",
        cursor: "pointer",
        background: "#fff",
        transition: "border-color 0.15s",
        marginBottom: 8
      }}
    >
      <svg
        viewBox={"0 0 " + sw + " " + sh}
        width="100%"
        style={{ display: "block" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <rect width={sw} height={sh} fill={slide.background.type === "solid" ? slide.background.color : "#f9fafb"} />
        {slide.elements.map((el) => {
          if (el.type === "text") {
            const fontSize = Math.max(2, el.fontSize * 0.115);
            const textColor = el.color;
            const lines = Math.max(1, Math.round(el.h / (el.fontSize * 1.4)));
            const lineH = Math.max(1.5, scaleH(el.h) / lines);
            const bars = [];
            for (let i = 0; i < lines; i++) {
              const barW = i === 0 ? scaleW(el.w) : scaleW(el.w) * (0.6 + Math.random() * 0.35);
              bars.push(
                <rect
                  key={i}
                  x={scaleX(el.x)}
                  y={scaleY(el.y) + i * lineH + 0.5}
                  width={Math.max(1, barW)}
                  height={Math.max(1, lineH * 0.55)}
                  rx={1}
                  fill={textColor}
                  opacity={el.opacity ?? 1}
                />
              );
            }
            return <g key={el.id}>{bars}</g>;
          }
          if (el.type === "shape") {
            const shapeFill = el.fill ?? "transparent";
            const shapeStroke = el.stroke ?? "none";
            const rx = el.shape === "roundRect" ? 3 : el.shape === "ellipse" ? undefined : 0;
            return el.shape === "ellipse" ? (
              <ellipse
                key={el.id}
                cx={scaleX(el.x) + scaleW(el.w) / 2}
                cy={scaleY(el.y) + scaleH(el.h) / 2}
                rx={scaleW(el.w) / 2}
                ry={scaleH(el.h) / 2}
                fill={shapeFill}
                stroke={shapeStroke}
                strokeWidth={Math.max(0.5, (el.strokeWidth ?? 0) * 0.115)}
                opacity={el.opacity ?? 1}
              />
            ) : (
              <rect
                key={el.id}
                x={scaleX(el.x)}
                y={scaleY(el.y)}
                width={scaleW(el.w)}
                height={scaleH(el.h)}
                rx={rx}
                fill={shapeFill}
                stroke={shapeStroke}
                strokeWidth={Math.max(0.5, (el.strokeWidth ?? 0) * 0.115)}
                opacity={el.opacity ?? 1}
              />
            );
          }
          return null;
        })}
      </svg>
      <div style={{
        fontSize: 11,
        color: isActive ? "#2563eb" : "#6b7280",
        padding: "3px 6px",
        textAlign: "center",
        borderTop: "1px solid #f3f4f6",
        background: isActive ? "#eff6ff" : "#fafafa",
        fontWeight: isActive ? 600 : 400
      }}>
        {slide.index + 1}
      </div>
    </button>
  );
}
`;

content = content.replace(
  /^function SlidePreview/m,
  slideThumbnailCode + "\nfunction SlidePreview"
);

// Step 2: Replace the slide list buttons with SlideThumbnail components
// Find the "deck?.slides.map" section
content = content.replace(
  /(\{\s*deck\?\.slides\.map\()\(slide\)\s*=>\s*\(\s*\n(\s*)<div\s+className="editor-slide-row"[\s\S]*?<\/div>\s*\)\s*\)/,
  `\n              deck?.slides.map((slide) => (
                <SlideThumbnail
                  key={slide.id}
                  slide={slide}
                  isActive={slide.id === activeSlide?.id}
                  onClick={() => {
                    setActiveSlideId(slide.id);
                    setSelectedElementId(
                      slide.elements.find((element) => element.type === 'text')?.id ?? null
                    );
                  }}
                />
              ))`
);

// Step 3: Remove the up/down buttons - we need a cleaner section
// Actually looking again - the current slide row has the text button + up/down arrows
// The new design keeps thumbnails simpler. Let me replace the whole slide list content.

// Write back
fs.writeFileSync(path, content, "utf8");

const verify = fs.readFileSync(path, "utf8");
console.log("Has SlideThumbnail:", verify.includes("function SlideThumbnail"));
console.log("Has slide-thumb class:", verify.includes("slide-thumb"));
console.log("Has SlideThumbnail call:", verify.includes("<SlideThumbnail"));
console.log("Has SVG viewBox:", verify.includes("viewBox"));
