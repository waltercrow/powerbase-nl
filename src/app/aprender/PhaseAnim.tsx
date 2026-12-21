/** Animação curta de cada fase do turno. Repete sozinha; muda quando a fase muda. */
export function PhaseAnim({ phase }: { phase: number }) {
  return (
    <div className={`pa pa-${phase}`} key={phase} aria-hidden>
      {phase === 0 && (
        <>
          <span className="pa-zone" style={{ left: "6%" }}>Seus vampiros</span>
          <div className="pa-card vamp lockspin" style={{ left: "8%" }}>Vampiro</div>
          <div className="pa-card vamp lockspin d2" style={{ left: "26%" }}>Vampiro</div>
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
          <div className="pa-card vamp" style={{ left: "10%" }}>Vampiro</div>
          <div className="pa-card master fly-to-vamp">Blood Doll</div>
          <span className="pa-zone" style={{ left: "52%" }}>Sua mão</span>
          <div className="pa-card lib" style={{ left: "56%", top: "46%" }}>Carta</div>
          <div className="pa-card lib" style={{ left: "70%", top: "46%" }}>Carta</div>
          <div className="pa-card lib draw-in" style={{ left: "84%", top: "46%" }}>Nova</div>
          <span className="pa-tag">1 master por turno · compra outra para repor</span>
        </>
      )}
      {phase === 2 && (
        <>
          <span className="pa-zone" style={{ left: "6%" }}>Você</span>
          <div className="pa-card vamp lock-once" style={{ left: "8%" }}>Vampiro</div>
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
          <div className="pa-card vamp flip-out" style={{ left: "44%" }}>
            <span className="pa-blood"><i className="pa-a">4</i><i className="pa-b">6</i></span>
            Cap 6
          </div>
          <span className="pa-zone" style={{ right: "6%" }}>Em jogo</span>
          <span className="pa-tag">2 transferências · sangue = capacidade · entra em jogo</span>
        </>
      )}
      {phase === 4 && (
        <>
          <span className="pa-zone" style={{ left: "8%" }}>Sua mão</span>
          <div className="pa-card lib" style={{ left: "8%", top: "46%" }}>Carta</div>
          <div className="pa-card lib to-ash" style={{ left: "22%", top: "46%" }}>Combate</div>
          <div className="pa-card lib draw-in2" style={{ left: "36%", top: "46%" }}>Nova</div>
          <span className="pa-zone" style={{ right: "8%" }}>Cinzas (descarte)</span>
          <div className="pa-pile" style={{ right: "10%" }} />
          <span className="pa-tag">descarta 1 · compra 1 · a vez passa para a presa</span>
        </>
      )}
    </div>
  );
}
