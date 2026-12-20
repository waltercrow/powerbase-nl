/** Tela de carregamento: a logo de V:TES pulsando, meio transparente. No modo claro as cores se invertem. */
export default function Loading() {
  return (
    <div className="splash" role="status" aria-label="Carregando">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/vtes-logo.png" alt="" width={634} height={179} />
    </div>
  );
}
