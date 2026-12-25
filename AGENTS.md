<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## BOSS Educação

- Aplicação do módulo BOSS Educação, em `edu.boss.ao`. Segue as aplicações do restaurante e do hotel: os mesmos
  estilos (`app/globals.css`), a mesma `Moldura`, a mesma `Folha`, os mesmos estabelecimentos (`lib/casas.ts`).
- Os dados vêm só das funções do esquema `educacao` (`lib/api.ts`; formas em `lib/tipos.ts`). As migrações estão no
  repositório `appbossao` (`supabase/migrations/*_educacao*.sql`). Nenhuma tabela se lê directamente.
- Papéis: direcção (o dono e os gestores da empresa são sempre direcção), secretaria e professor. O professor só vê as
  suas turmas, sem contactos nem dinheiro: um ecrã nunca mostra mais do que a função devolve.
- Propinas: pagam-se pela ordem dos meses, com Factura-Recibo (o cliente do encarregado ou «Consumidor final»); as
  bolsas de empresa facturam-se à empresa em Factura a crédito (30 dias). Os documentos ficam na Facturação do BOSS.
- Notas de 0 a 20 por trimestre: avaliação contínua e prova, com o peso definido em Gestão › Escola (por exemplo 40/60).
  Com o trimestre fechado, as notas e as chamadas já não mudam.
- Dívidas: só se liga ao encarregado (`tel:`). A escola não envia mensagens a quem não a contactou primeiro.
- Português de Angola formal, com palavras simples.
- Portal do encarregado e do aluno (`/portal`, `components/portal/`): contas próprias, criadas pela função
  `educacao-portal` (appbossao) com `app_metadata.boss_portal = 'educacao'` e o endereço interno
  `<telefone>@encarregado.interno.local` ou `<sigla.processo>@aluno.interno.local`; a guarda em `public.handle_new_user`
  reconhece-as pelo endereço (o app_metadata só é gravado depois do gatilho) e não lhes cria empresa nem ficha no BOSS. O encarregado entra com o telefone (uma conta para todos os educandos, mesmo de escolas
  diferentes); o aluno, a partir da 7.ª classe, com `sigla.processo`, e não vê propinas. A senha provisória só aparece
  na ficha de acesso (aba «Portal» da ficha do aluno) e nunca fica guardada; a secretaria repõe-na. Sem SMS nem WhatsApp.
- Avisos e fórum da turma: ecrã `/avisos` da escola; o fórum é moderado pela direcção, secretaria e director de turma.
- Portal na demonstração («Colégio Pequenos Génios»): a encarregada Grace Mendes (telefone 900 331 837, mãe da Juliana,
  3.ª A, e do Rafael, 4.ª B) entra em «Encarregado ou aluno» com a senha das outras contas da demonstração. A conta está
  em `educacao.demo_contas` (personagem `encarregado`); depois de cada reposição, `educacao._demo_portal` volta a ligá-la
  aos educandos, repõe a senha e escreve os avisos e a conversa de exemplo. A demonstração não se repõe enquanto alguém
  usa o portal, os avisos ou o fórum (45 minutos). Só vai até à 4.ª classe (sem conta de aluno) e não tem trimestres
  fechados (o boletim ainda não aparece).
- As provas da base correm em `base-de-testes/provas_*.mjs`, contra a base de testes, com as contas de
  `02_dados_escola.sql` (a senha vem da variável `SENHA`, nunca fica no repositório).

## Por fazer

- Demonstração em produção: correr `producao/01_demonstracao.sql` depois das migrações (confirmar o NIF e o código de isenção).
- Avisos (Progressier: aplicação própria do BOSS Educação, chave só nos segredos das funções).

## Produção

- A aplicação está em `https://edu.boss.ao` (projecto Vercel `boss-educacao`, ramo `main`; o domínio é um CNAME no
  Cloudflare, como o de `hotel.boss.ao`). As variáveis `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  de produção apontam para a base do BOSS; sem elas, e nas pré-visualizações, a aplicação liga-se à base de testes.
- A base do BOSS recebe as migrações `*_educacao*.sql` do repositório `appbossao` pela mesma ordem dos ficheiros.
- Avisos (Progressier): quando existir a aplicação «BOSS Educação» no Progressier, o código dela vai para a variável
  `NEXT_PUBLIC_PROGRESSIER_ID` de produção e a chave para os segredos das funções (`PROGRESSIER_EDUCACAO_API_KEY`), nunca
  a do BOSS nem a de outro módulo.

## Sem internet

- A peça comum está em `lib/sem-rede/` (copiada do boss-hotel; ver o README dessa pasta) e a ligação à escola em
  `lib/semRede.ts`.
- Sem internet funcionam as Turmas, a lista de alunos da turma, a Chamada e a Pauta, a partir de cópias no aparelho; a
  chamada e as notas ficam numa fila. As matrículas, o fecho, o portal e os avisos precisam de ligação.
- O professor recebe as cópias das suas turmas ao entrar com internet; a direcção e a secretaria só guardam o que
  abrirem. Só se guarda o necessário (número, nome, marcas e notas): nunca contactos, encarregados ou dinheiro, nem as
  notas das faltas (motivos de justificação). Tudo sai do aparelho ao sair da conta.
- A chamada e as notas vão sempre pelas funções `educacao.chamada_sem_rede` e `educacao.notas_sem_rede` (migração
  `20270422090000_educacao_sem_rede.sql` no appbossao), com ou sem internet: recusam repetidos pelo número do envio e,
  quando alguém guardou depois no BOSS, fica o mais recente e a faixa avisa.
- A prova no navegador está em `base-de-testes/sem-rede/provas_navegador.mjs` e não toca em nenhuma base.

## Facturas sem internet (receber propinas)

- A direcção e a secretaria recebem propinas, multas e artigos sem internet em «Alunos» (e na ficha do aluno): a
  Factura-Recibo é emitida no aparelho, com a série própria dele (`BOSS-CTn-AA`, pedida à função `contingencia-serie`
  com `aplicacao: "educacao"`), o hash encadeado e a menção «Emitido em contingência, pendente de autorização.», e
  segue para o BOSS e para a AGT quando a ligação volta (`educacao.pagar_contingencia`, migração
  `20270630090000_educacao_contingencia.sql` no appbossao; peça comum `public._contingencia_*`).
- Código: `lib/contingencia.ts` (série, cópia, emitir, enviar), `lib/contingenciaContas.ts` (contas iguais às da
  base), `components/SemInternet.tsx` (ecrãs). Ligado em todas as escolas (`educacao.definicoes.contingencia`).
- A cópia das propinas por pagar, alunos, artigos e clientes é da pessoa e da escola, vale 3 dias e sai ao sair da
  conta. As facturas emitidas NÃO saem ao sair: já foram impressas e têm de chegar à AGT; seguem com a próxima pessoa
  da direcção ou da secretaria da mesma empresa que entrar no aparelho. Os dados saem quando o BOSS as recebe.
- Mesmas regras do «Receber» com internet: propinas pela ordem dos meses, multa só dispensada pela direcção, pagamento
  em duas partes, cliente do encarregado, Consumidor final, guardado ou nome e NIF escritos (criado no BOSS ao enviar).
- Escola sem a AGT ligada (Jordão, 25/12/2026): emite na mesma sem internet, numa série `sem_agt` (dada pela
  `contingencia-serie`); o talão leva o número do BOSS e não leva a menção, e a factura não vai à AGT.
- Provas: `base-de-testes/contingencia/` (`repor.sh` com Postgres local, `contas.test.mjs`, `provas_navegador.mjs`).
