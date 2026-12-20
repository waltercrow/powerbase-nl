import { initials } from "@/lib/initials";

/** Foto do jogador, ou as iniciais quando não há foto. */
export function Avatar({ playerId, name, version, size }: { playerId: number; name: string; version?: number; size?: number }) {
  const style = size ? { width: size, height: size, fontSize: Math.round(size * 0.36) } : undefined;
  if (version) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="avatar" src={`/api/fotos/${playerId}?v=${version}`} alt="" style={style} />;
  }
  return (
    <span className="avatar" style={style}>
      {initials(name)}
    </span>
  );
}
