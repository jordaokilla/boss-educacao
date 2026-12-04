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
- As provas da base correm em `base-de-testes/provas_*.mjs`, contra a base de testes, com as contas de
  `02_dados_escola.sql` (a senha vem da variável `SENHA`, nunca fica no repositório).

## Por fazer

- Demonstração em produção: correr `producao/01_demonstracao.sql` depois das migrações (confirmar o NIF e o código de isenção).
- Avisos (Progressier: aplicação própria do BOSS Educação, chave só nos segredos das funções).
- Contas de demonstração do portal no «Colégio Pequenos Génios» (o `_demo_repor` recria os alunos e apaga as ligações).

## Produção

- A aplicação está em `https://edu.boss.ao` (projecto Vercel `boss-educacao`, ramo `main`; o domínio é um CNAME no
  Cloudflare, como o de `hotel.boss.ao`). As variáveis `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  de produção apontam para a base do BOSS; sem elas, e nas pré-visualizações, a aplicação liga-se à base de testes.
- A base do BOSS recebe as migrações `*_educacao*.sql` do repositório `appbossao` pela mesma ordem dos ficheiros.
- Avisos (Progressier): quando existir a aplicação «BOSS Educação» no Progressier, o código dela vai para a variável
  `NEXT_PUBLIC_PROGRESSIER_ID` de produção e a chave para os segredos das funções (`PROGRESSIER_EDUCACAO_API_KEY`), nunca
  a do BOSS nem a de outro módulo.
