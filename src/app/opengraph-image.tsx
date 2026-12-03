import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";
import { ImageResponse } from "next/og";
import { BAR_WIDTH, BAR_X, BARS } from "@/lib/barcode";

export const alt = "A Splitin receipt torn in two";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#37352f";
const GREEN = "#2f7552";
const HEIGHT = 420;

function paperPath(width: number, torn: "left" | "right", seed: number) {
  let s = seed;
  const jitter = () => ((s = (s * 9301 + 49297) % 233280) / 233280) * 10;
  const points: [number, number][] = [];
  for (let x = 0; x <= width; x += 6) points.push([x, (x / 6) % 2 ? 0 : 7]);
  if (torn === "right") for (let y = 8; y < HEIGHT; y += 9) points.push([width - jitter(), y]);
  points.push([width, HEIGHT], [0, HEIGHT]);
  if (torn === "left") for (let y = HEIGHT - 8; y > 0; y -= 9) points.push([jitter(), y]);
  return `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L")} Z`;
}

function paper(
  {
    x,
    y,
    width,
    rotate,
    torn,
    seed,
  }: { x: number; y: number; width: number; rotate: number; torn: "left" | "right"; seed: number },
  children: ReactNode,
) {
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width,
        height: HEIGHT,
        display: "flex",
        transform: `rotate(${rotate}deg)`,
      }}
    >
      <div style={{ position: "absolute", display: "flex", filter: "drop-shadow(0 20px 40px rgba(0,0,0,0.5))" }}>
        <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`}>
          <path d={paperPath(width, torn, seed)} fill="#ffffff" />
        </svg>
      </div>
      <div style={{ position: "absolute", width, height: HEIGHT, display: "flex", overflow: "hidden" }}>{children}</div>
    </div>
  );
}

const barcode = (left: number) => (
  <div style={{ position: "absolute", left, bottom: 34, display: "flex" }}>
    <svg width={760} height={54} viewBox={`0 0 ${BAR_WIDTH} 34`} preserveAspectRatio="none">
      {BARS.map((w, i) => (
        <rect key={i} x={BAR_X[i]} width={w} height={34} fill={INK} />
      ))}
    </svg>
  </div>
);

const word = (text: string, color: string, left: number) => (
  <div
    style={{
      position: "absolute",
      left,
      top: 92,
      display: "flex",
      fontFamily: "Jakarta",
      fontSize: 176,
      fontWeight: 800,
      color,
      letterSpacing: -8,
      lineHeight: 1,
    }}
  >
    {text}
  </div>
);

export default async function Image() {
  const [jakarta, plex] = await Promise.all([
    readFile(join(process.cwd(), "assets/PlusJakartaSans-ExtraBold.woff")),
    readFile(join(process.cwd(), "assets/IBMPlexMono-Bold.woff")),
  ]);

  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#0e131b" }}>
      {paper(
        { x: 96, y: 112, width: 560, rotate: -5, torn: "right", seed: 11 },
        <>
          <div
            style={{
              position: "absolute",
              left: 50,
              top: 34,
              display: "flex",
              fontFamily: "Plex",
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: 6,
              color: "#9a9893",
            }}
          >
            NO. 0001
          </div>
          {word("split", INK, 50)}
          {barcode(50)}
        </>,
      )}
      {paper(
        { x: 700, y: 92, width: 340, rotate: 7, torn: "left", seed: 29 },
        <>
          {word("in", GREEN, 30)}
          {barcode(-480)}
        </>,
      )}
    </div>,
    {
      ...size,
      fonts: [
        { name: "Jakarta", data: jakarta, weight: 800, style: "normal" },
        { name: "Plex", data: plex, weight: 700, style: "normal" },
      ],
    },
  );
}
