import type { CSSProperties } from "react";

const K = "https://static.krcg.org/card/";
/** Imagem real da carta por trás do desenho; sem a imagem, fica o fundo colorido. */
const art = (slug: string, style?: CSSProperties): CSSProperties => ({ ...style, ["--img" as string]: `url(${K}${slug})` });

/** Animação curta de cada fase do turno. Repete sozinha; muda quando a fase muda. */
export function PhaseAnim({ phase }: { phase: number }) {
  return (
    <div className={`pa pa-${phase}`} key={phase} aria-hidden>
      {phase === 0 && (
        <>
          <span className="pa-zone" style={{ left: "6%" }}>Seus vampiros</span>
          <div className="pa-card vamp real lockspin" style={art("ansong1.jpg", { left: "8%" })}><em>Anson</em></div>
          <div className="pa-card vamp real lockspin d2" style={art("marielladythunderg1.jpg", { left: "26%" })}><em>Mariel</em></div>
          <span className="pa-tag up">virado → desvirado</span>
          <div className="pa-edge">EDGE</div>
          <div className="pa-pool" style={{ right: "8%" }}>
            <small>pool</small>
            <b className="pa-a">12</b>
            <b className="pa-b">13</b>
          </div>
        </>
      )}
      {phase === 1 && (
        <>
          <span className="pa-zone" style={{ left: "8%" }}>Em jogo</span>
          <div className="pa-card vamp real" style={art("ansong1.jpg", { left: "10%" })}><em>Anson</em></div>
          <div className="pa-card master real fly-to-vamp" style={art("blooddoll.jpg")}><em>Blood Doll</em></div>
          <span className="pa-zone" style={{ left: "52%" }}>Sua mão</span>
          <div className="pa-card lib real" style={art("governtheunaligned.jpg", { left: "56%", top: "46%" })}><em>Govern</em></div>
          <div className="pa-card lib real" style={art("deflection.jpg", { left: "70%", top: "46%" })}><em>Deflection</em></div>
          <div className="pa-card lib real draw-in" style={art("conditioning.jpg", { left: "84%", top: "46%" })}><em>Nova</em></div>
          <span className="pa-tag">1 master por turno · compra outra para repor</span>
        </>
      )}
      {phase === 2 && (
        <>
          <span className="pa-zone" style={{ left: "6%" }}>Você</span>
          <div className="pa-card vamp real lock-once" style={art("ansong1.jpg", { left: "8%" })}><em>Anson</em></div>
          <div className="pa-arrow" />
          <span className="pa-zone" style={{ right: "10%" }}>Presa</span>
          <div className="pa-pool prey" style={{ right: "10%" }}>
            <small>pool</small>
            <b className="pa-a">30</b>
            <b className="pa-b">29</b>
          </div>
          <span className="pa-tag">o vampiro vira ao agir · bleed de 1</span>
        </>
      )}
      {phase === 3 && (
        <>
          <div className="pa-pool" style={{ left: "6%" }}>
            <small>seu pool</small>
            <b className="pa-a">27</b>
            <b className="pa-b">25</b>
          </div>
          <span className="pa-drop d1">●</span>
          <span className="pa-drop d2">●</span>
          <span className="pa-zone" style={{ left: "40%" }}>Região não controlada</span>
          <div className="pa-card vamp real flip-out" style={art("cardbackcrypt.webp", { left: "44%" })}>
            <span className="pa-blood"><i className="pa-a">4</i><i className="pa-b">6</i></span>
            <em>Cap 6</em>
          </div>
          <span className="pa-zone" style={{ right: "6%" }}>Em jogo</span>
          <span className="pa-tag">2 transferências · sangue = capacidade · entra em jogo</span>
        </>
      )}
      {phase === 4 && (
        <>
          <span className="pa-zone" style={{ left: "8%" }}>Sua mão</span>
          <div className="pa-card lib real" style={art("bonding.jpg", { left: "8%", top: "46%" })}><em>Bonding</em></div>
          <div className="pa-card lib real to-ash" style={art("tornsignpost.jpg", { left: "22%", top: "46%" })}><em>Combate</em></div>
          <div className="pa-card lib real draw-in2" style={art("freakdrive.jpg", { left: "36%", top: "46%" })}><em>Nova</em></div>
          <span className="pa-zone" style={{ right: "8%" }}>Cinzas (descarte)</span>
          <div className="pa-pile" style={{ right: "10%" }} />
          <span className="pa-tag">descarta 1 · compra 1 · a vez passa para a presa</span>
        </>
      )}
    </div>
  );
}
