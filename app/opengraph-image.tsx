import { engineList } from "@/lib/engine-names";
import { ImageResponse } from "next/og";

export const alt = "Shortlisted: is AI recommending your business?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Share card for links to the site (Slack, LinkedIn, X, iMessage). */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#F7F8FA", color: "#0B0D12", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="72" height="72" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="8" fill="#3452FF" />
            <path d="M7 10.6l2.6 2.6L14.4 8" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M17.5 10.6H25" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M8.5 17.5H23" stroke="#fff" strokeOpacity=".8" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M8.5 23.5H18.5" stroke="#fff" strokeOpacity=".6" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
          <span style={{ fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>Shortlisted</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <span style={{ fontSize: 76, fontWeight: 700, letterSpacing: -3, lineHeight: 1.05 }}>Is AI recommending your business?</span>
          <span style={{ fontSize: 32, color: "#5C6370", lineHeight: 1.35 }}>See what {engineList()} tells your customers, who it recommends instead, and the fixes that change it.</span>
        </div>
        <div style={{ display: "flex", gap: 14, fontSize: 26 }}>
          <span style={{ background: "#3452FF", color: "#fff", padding: "10px 22px", borderRadius: 999 }}>Free check in 30 seconds</span>
          <span style={{ background: "#EEF1FF", color: "#3452FF", padding: "10px 22px", borderRadius: 999 }}>tryshortlisted.vercel.app</span>
        </div>
      </div>
    ),
    size,
  );
}
