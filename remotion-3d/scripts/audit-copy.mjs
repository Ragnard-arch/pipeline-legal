#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");
const COPY_PATH = path.join(SRC, "copy.json");
const FINAL_COMPONENTS = ["Finora3D.tsx", "Proof3D.tsx", "StoryReel3D.tsx"];

const BANNED_PATTERNS = [
  ["3D", /(?<![A-Za-z0-9])3d(?![A-Za-z0-9])/i],
  ["slideshow", /slideshows?/i],
  ["prompt", /prompts?/i],
  ["panel", /panels?/i],
  ["frame", /frames?|framed|framing/i],
  ["proof", /proofs?/i],
  ["draft", /drafts?|drafted/i],
  ["test", /tests?|tested|testing/i],
  ["placeholder", /placeholders?/i],
  ["TODO", /(?<![A-Za-z0-9])TODO(?![A-Za-z0-9])/i],
  ["concept", /concepts?/i],
  ["Remotion", /remotion/i],
  ["Three.js", /three\.js/i],
  ["SVG", /(?<![A-Za-z0-9])svgs?(?![A-Za-z0-9])/i],
  ["AI", /(?<![A-Za-z0-9])ai(?![A-Za-z0-9])/i],
  ["render", /renders?|rendered|rendering/i],
  ["demo", /demos?/i],
  ["mock", /mocks?|mocked|mocking/i],
  ["template-test", /template-tests?/i],
];

const WRONG_BRAND_PATTERNS = [
  ["Finora", /(?<![A-Za-z0-9])finora(?![A-Za-z0-9])/i],
  ["Studium", /studium/i],
  ["Calender", /calender/i],
  ["Objectifs", /objectifs/i],
];

const VERIFIED_STATS = new Set(["28", "94", "3,168", "11,524", "2,950", "2,000", "1,200"]);
const ALLOWED_YEARS = new Set(["2027"]);

const errors = [];
const visibleEntries = [];
const scannedLiterals = [];

function fail(message) {
  errors.push(message);
}

function addVisible(source, text, { fromCopy = true } = {}) {
  visibleEntries.push({ source, text, fromCopy });
}

function walkCopy(value, location, section, key = "") {
  if (typeof value === "string") {
    const label = `${location}${key ? `[${key}]` : ""}`;
    addVisible(`copy.json:${label}`, value, { fromCopy: true });
    validateCopyEntry(label, value);
    return;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      fail(`copy.json:${location} must not be empty`);
    }
    value.forEach((item, index) => {
      walkCopy(item, `${location}[${index}]`, section, key);
    });
    return;
  }
  if (value && typeof value === "object") {
    for (const [childKey, childValue] of Object.entries(value)) {
      walkCopy(childValue, location ? `${location}.${childKey}` : childKey, section, childKey);
    }
    return;
  }
  fail(`copy.json:${location} must contain only strings, arrays, or objects`);
}

function validateCopyEntry(label, text) {
  if (text.trim().length === 0) {
    fail(`copy.json:${label} must not be blank`);
  }
  validateText(`copy.json:${label}`, text, { checkNumbers: true });
}

function validateText(source, text, { checkNumbers = true } = {}) {
  for (const [label, pattern] of BANNED_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      fail(`${source}: banned internal term "${label}" in ${JSON.stringify(text)}`);
    }
  }
  for (const [label, pattern] of WRONG_BRAND_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      fail(`${source}: rejected brand/product spelling "${label}" in ${JSON.stringify(text)}`);
    }
  }
  if (/fnoura/i.test(text)) {
    const remainder = text.replace(/FNOURA STUDIO/g, "");
    if (/fnoura/i.test(remainder)) {
      fail(`${source}: brand must be written exactly "FNOURA STUDIO" in ${JSON.stringify(text)}`);
    }
  }
  if (checkNumbers) {
    validateNumbers(source, text);
  }
}

function validateNumbers(source, text) {
  if (/(?<!\d)1,?490(?!\d)/.test(text)) {
    fail(`${source}: stale stat "1,490" is forbidden in ${JSON.stringify(text)}`);
  }
  for (const match of text.matchAll(/\d{1,3}(?:,\d{3})+(?:\.\d+)?/g)) {
    const value = match[0];
    if (!VERIFIED_STATS.has(value)) {
      fail(`${source}: unverified stat "${value}" in ${JSON.stringify(text)}; allowed: ${[...VERIFIED_STATS].join(", ")}`);
    }
  }
  for (const match of text.matchAll(/(?<![\d,.-])\d{4,}(?![\d,.-])/g)) {
    const digits = match[0];
    if (ALLOWED_YEARS.has(digits)) {
      continue;
    }
    const withCommas = Number(digits).toLocaleString("en-US");
    if (VERIFIED_STATS.has(withCommas)) {
      fail(`${source}: verified stat must use comma formatting "${withCommas}" in ${JSON.stringify(text)}`);
    } else {
      fail(`${source}: unverified or stale number "${digits}" in ${JSON.stringify(text)}`);
    }
  }
}

const TECHNICAL_ATTRS = new Set([
  "style",
  "className",
  "id",
  "key",
  "name",
  "src",
  "href",
  "filter",
  "fill",
  "fillOpacity",
  "fillRule",
  "stroke",
  "strokeWidth",
  "strokeOpacity",
  "strokeLinecap",
  "strokeLinejoin",
  "strokeDasharray",
  "viewBox",
  "d",
  "points",
  "transform",
  "preserveAspectRatio",
  "xmlns",
  "xmlnsXlink",
  "version",
  "encoding",
  "x",
  "y",
  "x1",
  "x2",
  "y1",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "offset",
  "stopColor",
  "stopOpacity",
  "opacity",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "letterSpacing",
  "lineHeight",
  "width",
  "height",
  "left",
  "right",
  "top",
  "bottom",
  "type",
  "values",
  "result",
  "operator",
  "color",
  "emissive",
  "emissiveIntensity",
  "emissiveMap",
  "tone",
  "attach",
  "args",
  "emissive",
  "metalness",
  "roughness",
  "clearcoat",
  "clearcoatRoughness",
  "sheen",
  "sheenColor",
  "sheenRoughness",
  "envMapIntensity",
  "transparent",
  "depthWrite",
  "depthTest",
  "side",
  "blending",
  "wireframe",
  "vertexColors",
  "flatShading",
  "toneMapped",
  "intensity",
  "distance",
  "angle",
  "penumbra",
  "decay",
  "groundColor",
  "castShadow",
  "receiveShadow",
  "fog",
  "near",
  "far",
  "background",
  "map",
  "normalMap",
  "roughnessMap",
  "alphaMap",
  "aoMap",
  "position",
  "rotation",
  "scale",
  "visible",
  "renderOrder",
  "baseFrequency",
  "numOctaves",
  "seed",
  "stitchTiles",
  "gl",
  "camera",
  "shadows",
  "dpr",
  "frameloop",
  "linear",
  "flat",
  "legacy",
  "alpha",
  "antialias",
  "stencil",
  "powerPreference",
  "preserveDrawingBuffer",
  "failIfMajorPerformanceCaveat",
  "maxDelta",
  "precision",
  "outputColorSpace",
]);

const TECHNICAL_CALLS = new Set(["delayRender", "continueRender", "staticFile", "interpolate", "spring", "useCurrentFrame"]);

function isTechnicalLiteral(text, ancestors) {
  if (!text || text.trim().length === 0) {
    return true;
  }
  for (const ancestor of ancestors) {
    if (ts.isImportDeclaration(ancestor) || ts.isImportEqualsDeclaration(ancestor) || ts.isExportDeclaration(ancestor)) {
      return true;
    }
    if (ts.isTypeNode(ancestor) || ts.isInterfaceDeclaration(ancestor) || ts.isTypeAliasDeclaration(ancestor)) {
      return true;
    }
    if (ts.isCallExpression(ancestor)) {
      const callee = ancestor.expression;
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : "";
      if (TECHNICAL_CALLS.has(name)) {
        return true;
      }
      if (ts.isPropertyAccessExpression(callee) && callee.expression.getText() === "console") {
        return true;
      }
    }
    if (ts.isNewExpression(ancestor) && ancestor.expression.getText() === "RegExp") {
      return true;
    }
  }
  const trimmed = text.trim();
  if (/^#(?:[0-9a-f]{3,8})$/i.test(trimmed)) {
    return true;
  }
  if (/^(?:rgb|rgba|hsl|hsla)\(/i.test(trimmed) || /(?:linear|radial)-gradient\(/i.test(trimmed)) {
    return true;
  }
  if (/^-?[\d.]+(?:px|%|deg|s|ms|em|rem|vh|vw)?$/i.test(trimmed)) {
    return true;
  }
  if (/^[A-Za-z0-9_./:-]+\.(?:png|jpe?g|webp|mp3|wav|svg|m4a|json)$/i.test(trimmed)) {
    return true;
  }
  if (/^(?:Arial|Georgia|Times New Roman|Helvetica|Inter|serif|sans-serif|monospace|bold|normal|italic|absolute|relative|fixed|hidden|visible|none|center|flex|column|row|wrap|nowrap|pointer|screen|transparent|multiply|both|forwards|infinite|linear)\b/i.test(trimmed) && trimmed.length < 80) {
    return true;
  }
  if (/^url\(#/.test(trimmed) || /^reels\//.test(trimmed) || /^audio\//.test(trimmed)) {
    return true;
  }
  return false;
}

function scanSourceFile(filePath, relPath) {
  const sourceText = fs.readFileSync(filePath, "utf8");
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const isFinalComponent = FINAL_COMPONENTS.includes(relPath);

  function reportVisible(text, node, kind) {
    const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
    const source = `${relPath}:${line}`;
    const trimmed = text.trim();
    if (!trimmed || !/[\p{L}\p{N}]/u.test(trimmed)) {
      return;
    }
    if (isFinalComponent) {
      fail(`${source}: hardcoded visible ${kind} ${JSON.stringify(trimmed)} must live in copy.json`);
    }
    addVisible(`${source} [${kind}]`, trimmed, { fromCopy: false });
    validateText(`${source} [${kind}]`, trimmed, { checkNumbers: false });
  }

  function visit(node, ancestors, visibleContext = false) {
    if (ts.isImportDeclaration(node) || ts.isImportEqualsDeclaration(node) || ts.isExportDeclaration(node)) {
      return;
    }
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      return;
    }
    if (ts.isJsxText(node)) {
      reportVisible(node.getText(sourceFile), node, "JSX text");
      return;
    }
    if (ts.isJsxAttribute(node)) {
      const attrName = node.name.getText(sourceFile);
      if (TECHNICAL_ATTRS.has(attrName)) {
        return;
      }
      const init = node.initializer;
      if (init && ts.isStringLiteral(init)) {
        reportVisible(init.text, init, `attribute ${attrName}`);
        return;
      }
      if (init && ts.isJsxExpression(init) && init.expression) {
        visit(init.expression, [...ancestors, node], true);
        return;
      }
      return;
    }
    if (ts.isJsxExpression(node)) {
      if (!node.expression) {
        return;
      }
      const directChild = ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent);
      visit(node.expression, [...ancestors, node], visibleContext || directChild);
      return;
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const text = node.text;
      if (visibleContext) {
        reportVisible(text, node, "visible string");
        return;
      }
      if (!isTechnicalLiteral(text, ancestors)) {
        const location = `${relPath}:${sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1}`;
        scannedLiterals.push({ source: location, text });
        validateText(location, text, { checkNumbers: true });
      }
      return;
    }
    if (ts.isTemplateExpression(node)) {
      const parts = [node.head, ...node.templateSpans.map((span) => span.literal)];
      const staticText = parts.map((part) => part.text).join(" ");
      if (visibleContext) {
        for (const part of parts) {
          reportVisible(part.text, part, "visible template");
        }
      } else if (!isTechnicalLiteral(staticText, ancestors)) {
        const location = `${relPath}:${sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1}`;
        scannedLiterals.push({ source: location, text: staticText });
        validateText(`${location} [template]`, staticText, { checkNumbers: false });
      }
      for (const span of node.templateSpans) {
        visit(span.expression, [...ancestors, node], visibleContext);
      }
      return;
    }
    ts.forEachChild(node, (child) => visit(child, [...ancestors, node], visibleContext));
  }

  visit(sourceFile, []);
}

function listSourceFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listSourceFiles(full));
    } else if (/\.(?:tsx|ts)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

let copy;
try {
  copy = JSON.parse(fs.readFileSync(COPY_PATH, "utf8"));
} catch (error) {
  console.error(`Cannot read ${COPY_PATH}: ${error.message}`);
  process.exit(1);
}

if (!copy || typeof copy !== "object" || Array.isArray(copy)) {
  fail("copy.json must be a JSON object");
} else {
  if (copy.brand !== "FNOURA STUDIO") {
    fail(`copy.json:brand must be exactly "FNOURA STUDIO" (got ${JSON.stringify(copy.brand)})`);
  }
  if (copy.productName !== "2027 OUR MONEY, OUR PLAN") {
    fail(`copy.json:productName must be exactly "2027 OUR MONEY, OUR PLAN" (got ${JSON.stringify(copy.productName)})`);
  }
  if (!copy.scenes || typeof copy.scenes !== "object" || Array.isArray(copy.scenes)) {
    fail("copy.json:scenes must be an object");
  } else {
    for (const sceneKey of ["table", "pages", "tablet", "cta"]) {
      if (!copy.scenes[sceneKey]) {
        fail(`copy.json:scenes.${sceneKey} is required`);
      }
    }
    if (copy.scenes.cta?.eyebrow !== "FNOURA STUDIO") {
      fail(`copy.json:scenes.cta.eyebrow must be exactly "FNOURA STUDIO" (got ${JSON.stringify(copy.scenes.cta?.eyebrow)})`);
    }
  }
  if (!copy.subtitles || typeof copy.subtitles !== "object" || Array.isArray(copy.subtitles)) {
    fail("copy.json:subtitles must be an object");
  } else {
    const beatCounts = { table: 3, pages: 4, tablet: 4, cta: 3 };
    for (const key of Object.keys(copy.subtitles)) {
      if (!(key in beatCounts)) {
        fail(`copy.json:subtitles.${key} is not a beat group`);
      }
    }
    for (const [world, expected] of Object.entries(beatCounts)) {
      const variants = copy.subtitles[world];
      if (!Array.isArray(variants) || variants.length === 0) {
        fail(`copy.json:subtitles.${world} must be a non-empty array of variants`);
        continue;
      }
      variants.forEach((variant, index) => {
        if (!Array.isArray(variant) || variant.length !== expected) {
          fail(`copy.json:subtitles.${world}[${index}] must contain ${expected} beats`);
          return;
        }
        variant.forEach((beat, beatIndex) => {
          if (!beat || typeof beat !== "object" || Array.isArray(beat)) {
            fail(`copy.json:subtitles.${world}[${index}][${beatIndex}] must be an object`);
            return;
          }
          if (typeof beat.shot !== "string" || beat.shot.trim().length === 0) {
            fail(`copy.json:subtitles.${world}[${index}][${beatIndex}].shot must be a non-empty string`);
          }
          if (typeof beat.text !== "string" || beat.text.trim().length === 0) {
            fail(`copy.json:subtitles.${world}[${index}][${beatIndex}].text must be a non-empty string`);
          }
        });
      });
    }
  }
  walkCopy(copy, "", "copy");
}

for (const fullPath of listSourceFiles(SRC)) {
  const relPath = path.relative(SRC, fullPath).replaceAll("\\", "/");
  scanSourceFile(fullPath, relPath);
}

console.log("Visible on-screen strings (approved source: src/copy.json):");
visibleEntries.forEach((entry, index) => {
  console.log(`  ${String(index + 1).padStart(2, "0")}. [${entry.source}] ${entry.text}`);
});
const visibleOutsideCopy = visibleEntries.filter((entry) => !entry.fromCopy);
console.log(`\nVisible strings in video components outside copy.json: ${visibleOutsideCopy.length}`);
if (visibleOutsideCopy.length > 0) {
  visibleOutsideCopy.forEach((entry) => console.log(`  - [${entry.source}] ${entry.text}`));
}

if (errors.length > 0) {
  console.error(`\nCOPY AUDIT FAILED (${errors.length} problem${errors.length === 1 ? "" : "s"}):`);
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
  console.error("\nLeaks detected: yes");
  process.exit(1);
}

console.log(`\nCOPY AUDIT PASSED`);
console.log(`  visible strings: ${visibleEntries.length}`);
console.log(`  hardcoded visible copy outside copy.json: ${visibleOutsideCopy.length}`);
console.log(`  banned internal terms: 0`);
console.log(`  rejected brand/product spellings: 0`);
console.log(`  stale or unverified stats: 0`);
console.log(`  leaks: 0`);
console.log(`  scanned source literals: ${scannedLiterals.length}`);
