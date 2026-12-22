import { ImageResponse } from "next/og";

/** Cartão de caçada: a imagem 1080x1350 para mandar no WhatsApp. */
export function huntCard({ kicker, title, subtitle, rows, foot }: { kicker: string; title: string; subtitle: string; rows: { left: string; mid: string; right: string; gold?: boolean }[]; foot: string }) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "linear-gradient(180deg, #3a0308 0%, #0d0b0e 45%)", color: "#eee6e4", padding: "80px 72px", fontFamily: "serif" }}>
        <div style={{ display: "flex", fontSize: 30, letterSpacing: 8, color: "#e8c77a" }}>POWERBASE NL · {kicker.toUpperCase()}</div>
        <div style={{ display: "flex", fontSize: 96, marginTop: 28, lineHeight: 1.05 }}>{title}</div>
        <div style={{ display: "flex", fontSize: 36, color: "#a1979a", marginTop: 18 }}>{subtitle}</div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 56, gap: 18 }}>
          {rows.map((r, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", padding: "22px 28px", borderRadius: 18, border: `2px solid ${r.gold ? "#e8c77a" : "#ffffff22"}`, background: r.gold ? "#e8c77a14" : "#151216" }}>
              <div style={{ display: "flex", width: 120, fontSize: 44, color: r.gold ? "#e8c77a" : "#a1979a" }}>{r.left}</div>
              <div style={{ display: "flex", flex: 1, fontSize: 46 }}>{r.mid}</div>
              <div style={{ display: "flex", fontSize: 34, color: "#a1979a" }}>{r.right}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: "auto", fontSize: 28, color: "#6f6568" }}>{foot}</div>
      </div>
    ),
    { width: 1080, height: 1350 },
  );
}
