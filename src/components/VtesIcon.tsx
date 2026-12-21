import type { CSSProperties } from "react";

/**
 * Símbolo oficial do VTES em SVG, pintado com a cor do texto (máscara CSS).
 * back: "circle" põe o disco branco das disciplinas inferiores e dos tipos; "diamond" o losango das superiores;
 * "halo" contorna em branco, como o símbolo do clã na carta.
 */
export function VtesIcon({
  src,
  back,
  size,
  title,
  className,
}: {
  src: string;
  back?: "circle" | "diamond" | "halo";
  size?: number | string;
  title?: string;
  className?: string;
}) {
  const style = { "--vi": `url(${src})`, ...(size != null ? { fontSize: size } : {}) } as CSSProperties;
  return (
    <span className={`vi ${back ?? ""} ${className ?? ""}`} style={style} title={title} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <i />
    </span>
  );
}
