import Link from "next/link";
import { mailEnabled } from "@/lib/mail";
import { RecoverAccess } from "./RecoverAccess";

export const metadata = { title: "Recuperar acesso · Powerbase NL" };

export default function RecuperarPage() {
  return (
    <div className="pk">
      <div className="lb-head">
        <div>
          <h1>Recuperar ou pedir acesso</h1>
          <p className="lb-sub">Confirme o seu e-mail para voltar à sua conta ou entrar no grupo pela primeira vez.</p>
        </div>
      </div>
      {mailEnabled() ? <RecoverAccess /> : <p className="msg warn">A recuperação por e-mail ainda não está ligada. Use um código de recuperação na tela de entrar.</p>}
      <p className="pk-foot"><Link href="/entrar">Voltar para Entrar</Link></p>
    </div>
  );
}
