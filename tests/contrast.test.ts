import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function parseTokens(css: string): Map<string, string> {
  const tokens = new Map<string, string>();
  const regex = /(--aw-[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g;
  let match = regex.exec(css);
  while (match !== null) {
    const name = match[1];
    const hex = match[2];
    if (name && hex) {
      tokens.set(name, hex.toLowerCase());
    }
    match = regex.exec(css);
  }
  return tokens;
}

function relativeLuminance(hex: string): number {
  const r = Number.parseInt(hex.slice(1, 3), 16) / 255;
  const g = Number.parseInt(hex.slice(3, 5), 16) / 255;
  const b = Number.parseInt(hex.slice(5, 7), 16) / 255;

  const toLinear = (c: number): number =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("CSS token WCAG 2.1 AA contrast", () => {
  const cssPath = path.resolve(process.cwd(), "src/index.css");
  const css = fs.readFileSync(cssPath, "utf8");
  const tokens = parseTokens(css);

  it("verifies >= 4.5:1 contrast for all text/background pairs including AQI badges", () => {
    const textPairs: ReadonlyArray<readonly [string, string, string]> = [
      ["--aw-text", "--aw-bg", "primary text on page canvas"],
      ["--aw-text", "--aw-surface", "primary text on card surface"],
      ["--aw-text", "--aw-surface-muted", "primary text on muted surface"],
      ["--aw-text-muted", "--aw-bg", "muted text on page canvas"],
      ["--aw-text-muted", "--aw-surface", "muted text on card surface"],
      ["--aw-text-muted", "--aw-surface-muted", "muted text on muted surface"],
      ["--aw-accent-text", "--aw-accent", "white text on primary accent button"],
      ["--aw-accent-text", "--aw-accent-hover", "white text on primary accent hover"],
      ["--aw-danger-text", "--aw-danger-bg", "danger text on danger surface"],
      ["--aw-danger-text", "--aw-surface", "danger text on white surface"],
      ["--aw-aqi-good-text", "--aw-aqi-good-bg", "AQI good badge"],
      ["--aw-aqi-moderate-text", "--aw-aqi-moderate-bg", "AQI moderate badge"],
      ["--aw-aqi-usg-text", "--aw-aqi-usg-bg", "AQI sensitive groups badge"],
      ["--aw-aqi-unhealthy-text", "--aw-aqi-unhealthy-bg", "AQI unhealthy badge"],
      ["--aw-aqi-very-unhealthy-text", "--aw-aqi-very-unhealthy-bg", "AQI very unhealthy badge"],
      ["--aw-aqi-hazardous-text", "--aw-aqi-hazardous-bg", "AQI hazardous badge"],
    ];

    for (const [fgKey, bgKey, label] of textPairs) {
      const fg = tokens.get(fgKey);
      const bg = tokens.get(bgKey);
      assert.ok(fg && bg, `Missing token for ${label}`);
      const ratio = contrastRatio(fg, bg);
      assert.ok(ratio >= 4.5, `${label} contrast ${ratio.toFixed(2)} < 4.5`);
    }
  });

  it("verifies >= 3.0:1 contrast for UI boundaries, focus ring, and AQI borders", () => {
    const uiPairs: ReadonlyArray<readonly [string, string, string]> = [
      ["--aw-border", "--aw-surface", "input border on surface"],
      ["--aw-border", "--aw-bg", "input border on canvas"],
      ["--aw-focus", "--aw-surface", "focus ring on surface"],
      ["--aw-focus", "--aw-bg", "focus ring on canvas"],
      ["--aw-danger-border", "--aw-surface", "danger border on surface"],
      ["--aw-aqi-good-border", "--aw-surface", "good badge border"],
      ["--aw-aqi-moderate-border", "--aw-surface", "moderate badge border"],
      ["--aw-aqi-usg-border", "--aw-surface", "usg badge border"],
      ["--aw-aqi-unhealthy-border", "--aw-surface", "unhealthy badge border"],
      ["--aw-aqi-very-unhealthy-border", "--aw-surface", "very unhealthy badge border"],
      ["--aw-aqi-hazardous-border", "--aw-surface", "hazardous badge border"],
    ];

    for (const [fgKey, bgKey, label] of uiPairs) {
      const fg = tokens.get(fgKey);
      const bg = tokens.get(bgKey);
      assert.ok(fg && bg, `Missing token for ${label}`);
      const ratio = contrastRatio(fg, bg);
      assert.ok(ratio >= 3.0, `${label} UI contrast ${ratio.toFixed(2)} < 3.0`);
    }
  });
});
