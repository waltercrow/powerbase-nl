/** Tamanho da borda da mesa, em centésimos da largura da tela da mesa. Os mesmos números estão no CSS (.mz-rail). */
export const LANDSCAPE = { w: 80, h: 48 };
export const PORTRAIT = { w: 76, h: 97 };

/**
 * Lugar i de n na borda da mesa (retângulo de pontas redondas), a partir do centro.
 * O 1º fica no meio em cima e os outros seguem no sentido horário, com a mesma distância entre todos pela borda.
 */
export function seatSpot(i: number, n: number, { w, h }: { w: number; h: number }): { x: number; y: number } {
  const r = Math.min(w, h) / 2;
  const sx = w / 2 - r;
  const sy = h / 2 - r;
  const arc = (Math.PI * r) / 2;
  const quarter = sx + arc + sy;
  const d = (i * 4 * quarter) / n;
  const q = Math.floor(d / quarter + 1e-9) % 4;
  const rest = d - Math.floor(d / quarter + 1e-9) * quarter;
  // Os quartos pares vão do meio de cima (ou de baixo) para o lado; os ímpares fazem o caminho de volta, espelhado.
  const t = q % 2 ? quarter - rest : rest;
  let x: number, y: number;
  if (t <= sx) [x, y] = [t, -h / 2];
  else if (t <= sx + arc) {
    const a = (t - sx) / r;
    [x, y] = [sx + r * Math.sin(a), -sy - r * Math.cos(a)];
  } else [x, y] = [w / 2, -(quarter - t)];
  if (q === 1 || q === 2) y = -y;
  if (q >= 2) x = -x;
  const round = (v: number) => Math.round(v * 100) / 100 + 0;
  return { x: round(x), y: round(y) };
}

/** Colunas e linhas para mostrar n mesas juntas numa tela larga (TV). Vai como variáveis do CSS. */
export function gridShape(n: number): Record<string, number> {
  const cols = n <= 1 ? 1 : n === 2 || n === 4 ? 2 : n <= 6 ? 3 : 4;
  return { "--cols": cols, "--rows": Math.max(1, Math.ceil(n / cols)) };
}
