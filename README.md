# Powerbase NL

Leaderboard anual de playgroups de V:TES (Vampire: The Eternal Struggle).

O organizador lança, a cada dia de jogo, as mesas, os VPs e os GWs de cada jogador. Cada jogador entra com a própria conta e registra o deck que jogou. A leaderboard soma tudo por ano, mês ou desde o início, na ordem GW e depois VP.

## O que já funciona

- **Jogadores**: o organizador cadastra nome e VEKN ID e gera um código de acesso para cada um.
- **Login**: por código de acesso. O login com VEKN ID pelo [Archon](https://archon.vekn.net/) já está pronto e liga sozinho quando `ARCHON_CLIENT_ID` e `ARCHON_CLIENT_SECRET` forem configurados.
- **Chave de acesso (passkey)**: o jogador entra com a digital, o rosto ou o PIN do aparelho. Ao criar a primeira, o código fixo deixa de valer e ele recebe 8 códigos de recuperação de uso único. O organizador só precisa mandar o primeiro acesso. A chave fica presa ao domínio do site: se o domínio mudar, cada um cria outra.
- **Senha com segundo fator**: alternativa à chave. O jogador escolhe a senha (12 caracteres ou mais, sem palavras comuns nem dados pessoais) e confirma com um aplicativo autenticador ou um código por e-mail. Pode trocar os dois em Minha conta. O segredo do autenticador e o e-mail são cifrados com `SESSION_SECRET`: trocar essa variável obriga todos a vincular de novo.
- **Recuperar ou pedir acesso** (`/entrar/recuperar`): o jogador entra com o Google ou com qualquer e-mail e senha e volta para a conta sem o organizador. Quem não tem e-mail pede acesso pelo aparelho, e a tela entra sozinha quando o organizador liberar. Contas de organizador não são recuperadas só pelo e-mail.
- **Organizadores** só abrem as telas de organização depois de criar a chave ou a senha.
- **Dias de jogo**: data, local e, para cada jogador, mesas, VP (aceita meio ponto) e GW, com validação.
- **Decks**: importação pelo [KRCG](https://api.krcg.org/docs) a partir de um link do VDB, Amaranth ou VTES Decks, ou da lista colada em texto. Reimportar o link cria uma nova versão só se a lista mudou.
- **Leaderboard** por período, com mínimo de mesas opcional, e **página do jogador** com histórico e decklists.

A aparência é provisória.

## Rodar localmente

Precisa de Node.js 22 ou mais novo.

```bash
npm install
cp .env.example .env   # preencha SESSION_SECRET e SETUP_TOKEN
npm run dev
```

Sem `DATABASE_URL`, o app usa um banco local em `.data/` (PGlite), criado sozinho. Abra http://localhost:3000/setup para criar o primeiro organizador com o `SETUP_TOKEN`.

```bash
npm test        # testes
npm run lint    # checagem de tipos
```

## Colocar no ar (Vercel + Neon)

1. Importe este repositório na Vercel.
2. Em Storage, adicione um banco Neon (Postgres). A Vercel preenche `DATABASE_URL`.
3. Em Settings > Environment Variables, defina `SESSION_SECRET` (gere com `openssl rand -base64 32`), `APP_URL` (o endereço do site) e `SETUP_TOKEN`.
4. Faça o deploy. O build aplica as migrações do banco antes de compilar (`vercel.json`).
5. Abra `/setup`, crie o organizador e depois apague `SETUP_TOKEN`.

## Login com Google e com e-mail e senha (Firebase, grátis)

1. Crie um projeto em https://console.firebase.google.com e, em Authentication, ative Google e E-mail/senha.
2. Em Authentication > Configurações > Domínios autorizados, adicione o endereço do site.
3. Registre um app web e copie o `firebaseConfig` para `src/lib/firebaseConfig.ts` (os dados são públicos), ou defina `NEXT_PUBLIC_FIREBASE_CONFIG` com ele em JSON.

O Firebase confere a senha ou a conta Google e manda os e-mails de confirmação e de senha esquecida. O site confere a assinatura do Google e abre a própria sessão. Sem projeto, os botões não aparecem e a recuperação funciona só pelo aparelho.

## Login com VEKN ID (Archon)

1. Peça a um IC da VEKN o papel DEV na sua conta do Archon.
2. Em Perfil > Developer, registre o app com o escopo `profile:read` e a URL de callback `APP_URL/api/auth/archon/callback` (exatamente igual, sem barra no fim).
3. Configure `ARCHON_CLIENT_ID` e `ARCHON_CLIENT_SECRET` na Vercel.

O jogador é reconhecido pelo VEKN ID cadastrado pelo organizador. Quem não estiver cadastrado vê um aviso para procurar o organizador.

## Rotina diária e testes automáticos

- `/api/rotina-diaria`: a Vercel chama uma vez por dia, por volta das 8h (`vercel.json`). Manda os lembretes de cartas e de deck e exclui as contas com o prazo vencido. Para só a Vercel poder chamar, defina `CRON_SECRET` nas variáveis de ambiente.
- `.github/workflows/testes.yml`: confere tipos, testes e falhas graves nas bibliotecas a cada pull request. O Dependabot abre um pull request por mês com as atualizações.

## Serviços opcionais

Sem eles, o site funciona igual, só sem o serviço.

- **Fotos no Vercel Blob:** crie um Blob **privado** em Storage, no projeto da Vercel, e ligue ao projeto. As variáveis entram sozinhas. As fotos novas vão para lá e as antigas passam aos poucos, na rotina diária.
- **Aviso de erros no Sentry:** já ligado no site publicado, com o endereço em `src/lib/errorReport.ts`. Para usar outro projeto, defina `NEXT_PUBLIC_SENTRY_DSN`; vazio, desliga. O aviso sai sem cookies, cabeçalhos, e-mails, chaves dos links nem valores enviados ao banco.

## Estrutura

- `src/app`: páginas e ações (Next.js, App Router)
- `src/db`: esquema do banco (Drizzle) e conexão
- `src/lib`: regras de ranking, períodos, importação do KRCG, sessão e PKCE
- `drizzle/`: migrações SQL (gere com `npm run db:generate` após mudar o esquema)

Credenciais ficam só em `.env` (ignorado pelo Git) e nas variáveis da Vercel.
