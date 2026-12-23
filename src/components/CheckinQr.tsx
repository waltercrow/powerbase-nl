import { headers } from "next/headers";
import QRCode from "qrcode";
import { openCheckin } from "@/app/actions/signups";
import { signupsOf } from "@/lib/signups";

/** QR code do check-in: o organizador mostra na loja e cada jogador lê com o celular. */
export async function CheckinQr({ day }: { day: { id: number; checkinToken: string | null; signupLimit: number | null } }) {
  const { confirmed, waiting } = await signupsOf(day.id, day.signupLimit);
  const present = [...confirmed, ...waiting].filter((s) => s.checkedInAt);
  const missing = confirmed.filter((s) => !s.checkedInAt);
  let svg = "";
  let url = "";
  if (day.checkinToken) {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "powerbase-nl.vercel.app";
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    url = `${proto}://${host}/torneios/${day.id}/checkin?k=${day.checkinToken}`;
    svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
  }
  return (
    <details className="card ckq">
      <summary>Check-in por QR code ({present.length} presentes)</summary>
      {svg ? (
        <>
          <div className="ckq-code" dangerouslySetInnerHTML={{ __html: svg }} />
          <p className="faint">Mostre este código na loja. Quem ler com o celular e entrar na conta fica marcado como presente. O código só vale no dia do torneio.</p>
          <p>
            <a href={url} target="_blank" rel="noreferrer">Abrir o link do check-in</a>
          </p>
        </>
      ) : (
        <p className="faint">Gere o código no dia do torneio e mostre na loja.</p>
      )}
      <form action={openCheckin}>
        <input type="hidden" name="gameDayId" value={day.id} />
        <button type="submit" className="secondary">{svg ? "Trocar o código" : "Gerar o QR code"}</button>
      </form>
      {missing.length > 0 && (
        <p className="faint">Ainda sem check-in: {missing.map((s) => s.name.split(" ")[0]).join(", ")}.</p>
      )}
    </details>
  );
}
