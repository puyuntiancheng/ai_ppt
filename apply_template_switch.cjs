const { execSync } = require("child_process");
const fs = require("fs");
const baseDir = "D:/WWW/ppt_pro";

// Step 1: Add findTemplateByDeckTheme to templates/index.ts
{
  const path = baseDir + "/src/lib/templates/index.ts";
  let content = execSync("git show HEAD:src/lib/templates/index.ts", { cwd: baseDir, encoding: "utf8" });
  
  const helperCode = `
export function findTemplateByDeckTheme(themeId: string) {
  return builtinTemplates.find((t) => t.theme.id === themeId) ?? builtinTemplates[0];
}
`;
  content = content.replace(
    /^export function getTemplateById[\s\S]*?\n\}$/m,
    "$&" + helperCode
  );
  
  fs.writeFileSync(path, content, "utf8");
  console.log("[1/2] templates/index.ts updated, has helper:", content.includes("findTemplateByDeckTheme"));
}

// Step 2: Modify editor ui.tsx
{
  const path = baseDir + "/src/app/projects/[id]/editor/ui.tsx";
  const relPath = "src/app/projects/[id]/editor/ui.tsx";
  let content = execSync("git show HEAD:" + relPath, { cwd: baseDir, encoding: "utf8", maxBuffer: 2 * 1024 * 1024 });
  
  // Add template import
  content = content.replace(
    "import type {",
    "import { builtinTemplates, getTemplateById } from '@/lib/templates';\nimport type {"
  );
  
  // Add handleTemplateChange function
  const handleTemplateFn = `
  function handleTemplateChange(newTemplateId: string) {
    if (!deck) return;
    const template = getTemplateById(newTemplateId);
    const updatedSlides = deck.slides.map((slide) => {
      const layoutDef = template.layouts[slide.layout];
      const updatedElements = slide.elements.map((el) => {
        if (el.type === 'text') {
          const isHeading = el.role === 'title' || el.role === 'subtitle';
          return { ...el, color: isHeading ? template.theme.titleColor : template.theme.bodyColor };
        }
        if (el.type === 'shape' && el.fill) {
          return { ...el, fill: template.theme.primaryColor };
        }
        return el;
      });
      return {
        ...slide,
        background: layoutDef?.background ?? slide.background,
        elements: updatedElements
      };
    });
    const updatedDeck = {
      ...deck,
      theme: template.theme,
      slides: updatedSlides,
      updatedAt: new Date().toISOString()
    };
    setDeck(updatedDeck);
    markDirty();
  }
`;
  
  content = content.replace(
    /(\n  return \(\n    <div className="editor-shell stack">)/,
    handleTemplateFn + "$1"
  );
  
  // Add template selector in toolbar
  const templateSelector = `        <div className="editor-template-switch">
          <select
            data-testid="template-select"
            value={deck?.theme?.id ?? 'business-report'}
            onChange={(e) => handleTemplateChange(e.target.value)}
            style={{ fontSize: 14, padding: '4px 8px', borderRadius: 4, border: '1px solid #d1d5db', background: '#fff', color: '#1f2937' }}
          >
            {builtinTemplates.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        <div className="editor-actions">`;
  
  content = content.replace(
    '        <div className="editor-actions">',
    templateSelector
  );
  
  fs.writeFileSync(path, content, "utf8");
  
  const verify = fs.readFileSync(path, "utf8");
  console.log("[2/2] editor/ui.tsx updated");
  console.log("  builtinTemplates:", verify.includes("builtinTemplates"));
  console.log("  getTemplateById:", verify.includes("getTemplateById"));
  console.log("  handleTemplateChange:", verify.includes("handleTemplateChange"));
  console.log("  template-select:", verify.includes("template-select"));
  console.log("  editor-template-switch:", verify.includes("editor-template-switch"));
}
