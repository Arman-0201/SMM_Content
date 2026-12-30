import { Noto_Sans_Armenian, Sofia_Sans, Sofia_Sans_Extra_Condensed } from "next/font/google";

// The generated fallback is a local Arial, which has Armenian letters and would win over the Armenian font below.
const body = Sofia_Sans({ subsets: ["latin", "cyrillic"], variable: "--f-body", display: "swap", adjustFontFallback: false });
const display = Sofia_Sans_Extra_Condensed({ subsets: ["latin", "cyrillic"], weight: "800", variable: "--f-display", display: "swap", adjustFontFallback: false });
const hy = Noto_Sans_Armenian({ subsets: ["armenian", "latin"], axes: ["wdth"], variable: "--f-hy", display: "swap" });

export const fontVars = `${body.variable} ${display.variable} ${hy.variable}`;
