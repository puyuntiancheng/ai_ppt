const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx";
let content = fs.readFileSync(path, "utf8");

// Replace the entire slide list section
const oldSlideList = /\{\s*deck\?\.slides\.map\(\(slide\)\s*=>\s*\(\s*\n\s*<div\s+key=\{slide\.id\}\s+className="editor-slide-row"[\s\S]*?\{\s*deck\?\s*\?\s*s\.index\s*===\s*deck\.slides\.length\s*-\s*1\s*:\s*true\s*\}\s*\n\s*onClick=\{\s*\(\)\s*=>\s*\{[\s\S]*?\}\s*\n\s*type="button"\s*\n\s*>\s*\n\s*↓/;

// Simpler approach: find the start and end markers
const startMarker = '{deck?.slides.map((slide) => (';
const endMarker = '))}';

const startIdx = content.indexOf(startMarker);
const afterStart = content.substring(startIdx);
// Find matching closing
let depth = 1;
let endIdx = 0;
for (let i = startMarker.length; i < afterStart.length; i++) {
  if (afterStart[i] === "(") depth++;
  if (afterStart[i] === ")") {
    depth--;
    if (depth === 0) {
      endIdx = i + 1;
      break;
    }
  }
}
const fullEnd = startIdx + endIdx + 2; // +2 for ")}"

const newSlideList = `{deck?.slides.map((slide) => (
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
              ))}`;

content = content.substring(0, startIdx) + newSlideList + content.substring(fullEnd);

fs.writeFileSync(path, content, "utf8");

const verify = fs.readFileSync(path, "utf8");
console.log("Has SlideThumbnail call:", verify.includes("<SlideThumbnail"));
console.log("Has old slide-row:", verify.includes("editor-slide-row"));
