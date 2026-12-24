/** Endereço que o aparelho amarra à chave de acesso: ela só funciona neste site, nunca numa cópia. */
export function relyingParty(host: string, forwardedProto?: string | null) {
  const hostname = host.replace(/:\d+$/, "").toLowerCase();
  const proto = forwardedProto?.split(",")[0].trim() || (hostname === "localhost" ? "http" : "https");
  return { rpID: hostname, origin: `${proto}://${host.toLowerCase()}` };
}

/** Nome curto do aparelho, para o jogador reconhecer a chave na lista. */
export function deviceLabel(userAgent: string) {
  const device = /iPad/.test(userAgent)
    ? "iPad"
    : /iPhone/.test(userAgent)
      ? "iPhone"
      : /Android/.test(userAgent)
        ? "Android"
        : /Windows/.test(userAgent)
          ? "Windows"
          : /CrOS/.test(userAgent)
            ? "Chromebook"
            : /Macintosh/.test(userAgent)
              ? "Mac"
              : /Linux/.test(userAgent)
                ? "Linux"
                : "Aparelho";
  const browser = /Edg/.test(userAgent)
    ? "Edge"
    : /SamsungBrowser/.test(userAgent)
      ? "Samsung Internet"
      : /Firefox|FxiOS/.test(userAgent)
        ? "Firefox"
        : /Chrome|CriOS/.test(userAgent)
          ? "Chrome"
          : /Safari/.test(userAgent)
            ? "Safari"
            : "";
  return browser ? `${device} · ${browser}` : device;
}
