import { ImageResponse } from "next/og";

export const alt = "Scrub Vibe — Confidence for every shift.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#073b36",
          padding: 70,
          color: "white",
        }}
      >
        <div style={{ display: "flex", fontSize: 40, letterSpacing: -1 }}>
          <span>SCRUB</span>
          <span style={{ marginLeft: 12, color: "#81c5b8" }}>VIBE</span>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: 86,
            lineHeight: 1.1,
          }}
        >
          <div>Confidence for</div>
          <div style={{ color: "#81c5b8" }}>every shift.</div>
        </div>
        <div style={{ display: "flex", fontSize: 24, color: "#dce9e5" }}>
          Medical scrubs and lab coats · Made in Egypt
        </div>
      </div>
    ),
    size,
  );
}
