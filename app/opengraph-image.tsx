import { ImageResponse } from "next/og"

export const runtime = "edge"
export const alt = "LiveQuiz — AI-powered multiplayer trivia"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#0E2A39",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "80px",
          fontFamily: "sans-serif",
        }}
      >
        {/* Logotype */}
        <div
          style={{
            fontSize: 110,
            fontWeight: 900,
            letterSpacing: "-2px",
            lineHeight: 1,
            marginBottom: "20px",
            display: "flex",
          }}
        >
          <span style={{ color: "#FFB627" }}>LIVE</span>
          <span style={{ color: "#ffffff" }}>QUIZ</span>
        </div>

        {/* Tagline */}
        <div
          style={{
            fontSize: 34,
            color: "rgba(255,255,255,0.65)",
            marginBottom: "40px",
            textAlign: "center",
            lineHeight: 1.4,
          }}
        >
          AI-powered multiplayer trivia
        </div>

        {/* Feature row */}
        <div
          style={{
            display: "flex",
            gap: "32px",
            fontSize: 22,
            color: "rgba(255,255,255,0.4)",
          }}
        >
          <span>Type a topic</span>
          <span style={{ color: "#FFB627" }}>→</span>
          <span>Claude generates questions</span>
          <span style={{ color: "#FFB627" }}>→</span>
          <span>Play live</span>
        </div>
      </div>
    ),
    { ...size }
  )
}
