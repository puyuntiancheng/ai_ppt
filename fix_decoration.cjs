const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/lib/templates/index.ts";
let content = fs.readFileSync(path, "utf8");

// 1. Add 'decoration' to the role enum
content = content.replace(
  "role: z.enum(['title', 'subtitle', 'body', 'image', 'chart', 'footer'])",
  "role: z.enum(['title', 'subtitle', 'body', 'image', 'chart', 'footer', 'decoration'])"
);

// 2. Add decoration field to layoutSlotSchema (after align, before closing })
content = content.replace(
  /(align: z\.enum\(\['left', 'center', 'right'\]\)\.optional\(\)\n)(\s*\},?\n*\s*\))/,
  `$1  decoration: z
    .object({
      shape: z.enum(['rect', 'roundRect', 'ellipse', 'line']),
      fill: hexColorSchema.optional(),
      stroke: hexColorSchema.optional(),
      strokeWidth: z.number().min(0).optional(),
      radius: z.number().min(0).optional(),
      opacity: z.number().min(0).max(1).optional()
    })
    .optional()
$2`
);

fs.writeFileSync(path, content, "utf8");

// Verify
const verify = fs.readFileSync(path, "utf8");
console.log("Has decoration in role:", verify.includes("'decoration'"));
console.log("Has decoration field:", verify.includes("decoration: z"));
