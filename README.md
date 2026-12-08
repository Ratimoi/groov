# Groov

Aplicativo de eventos e ingressos com compra em grupo. Usuários descobrem eventos, formam grupos e compram ingressos juntos.

## Stack

| Parte | Tecnologias |
|---|---|
| Backend | Node 24, Express 4, TypeScript, Prisma 7, PostgreSQL, Vitest |
| Frontend | React Native 0.88, Expo 58 (Expo Router), TypeScript, NativeWind (Tailwind CSS) |
| CI | GitHub Actions |

## Estrutura do projeto

```
groov/
├── backend/          # API Node.js + Express (TypeScript)
│   ├── prisma/             # schema.prisma e migrações do banco
│   ├── src/
│   │   ├── config/         # configurações (cliente Prisma)
│   │   ├── controllers/    # camada HTTP (recebe request, chama service)
│   │   ├── middlewares/    # middlewares Express (errorHandler)
│   │   ├── models/         # acesso a dados via Prisma
│   │   ├── repositories/   # reservado
│   │   ├── routes/         # definição das rotas
│   │   ├── services/       # regras de negócio
│   │   ├── types/          # tipos e DTOs
│   │   ├── utils/          # AppError, tratamento de erros do Prisma
│   │   ├── app.ts          # configuração do Express
│   │   └── server.ts       # ponto de entrada
│   └── tests/
└── frontend/         # App React Native + Expo (TypeScript)
    ├── assets/              # imagens, ícones, splash
    ├── app.json             # configuração do app (nome, ícone, plugins)
    ├── global.css           # diretivas do Tailwind
    ├── tailwind.config.js   # tema do NativeWind
    └── src/
        ├── app/             # telas e rotas (Expo Router: cada arquivo é uma tela)
        │   ├── _layout.tsx  # navegação raiz
        │   ├── index.tsx    # início
        │   ├── busca.tsx    # busca
        │   ├── grupos.tsx   # grupos
        │   └── perfil.tsx   # perfil
        ├── components/      # componentes reutilizáveis (ex.: NavBar)
        ├── constants/       # tema, cores e outras constantes
        ├── contexts/        # contextos React
        ├── hooks/           # hooks customizados
        ├── services/        # chamadas à API
        └── utils/           # funções utilitárias
```

## Como rodar

O projeto usa **Node 24**. Com o [nvm](https://github.com/nvm-sh/nvm), rode `nvm use` na raiz: a versão vem do `.nvmrc`.

### Backend

Precisa de um banco PostgreSQL. Preencha `DATABASE_URL` no `.env`.

```bash
cd backend
npm install
cp .env.example .env
npx prisma migrate dev   # aplica as migrações e gera o cliente Prisma
npm run dev              # roda o TypeScript direto e reinicia ao salvar
```

Outros scripts: `npm run build` compila para `dist/`, `npm start` roda o build, `npm run typecheck` checa os tipos e `npm test` roda os testes (Vitest + Supertest, sem precisar de banco).

Rotas disponíveis:

| Rota | Acesso | Descrição |
|---|---|---|
| `GET /health`, `GET /health/db` | público | Saúde da API e da conexão com o banco |
| `POST /auth/login` | público | Login com `{ email, senha }`; devolve `{ token, usuario }` |
| `GET /auth/me` | logado | Dados do usuário do token |
| `POST /usuarios` | público | Cadastro (sempre como `CLIENTE`) |
| `GET, PUT, DELETE /usuarios/:id` | só o próprio usuário | |
| `POST /grupos`, `GET /grupos` | logado | Cria um grupo (o líder é você) e lista os grupos de que você participa |
| `GET /grupos/:id`, `GET /grupos/:id/members` | membros do grupo | Quem não participa recebe 404 |
| `PUT, DELETE /grupos/:id`, `POST /grupos/:id/members` | líder do grupo | Renomear, apagar e convidar membros |
| `DELETE /grupos/:id/members/:usuarioId` | líder ou o próprio membro | Remover alguém ou sair do grupo; o líder não pode ser removido |
| `POST /grupos/compras` | logado | Inicia uma compra em grupo (o iniciador é você e precisa ser membro do grupo) |
| `GET /grupos/compras`, `GET /grupos/compras/:id` | participantes da compra | Lista só as suas; as demais respondem 404 |
| `POST /grupos/compras/:id/pagar` | participante da compra | Paga a sua cota (pagamento simulado). O último a pagar confirma a compra e emite os ingressos. Compras vencidas expiram na primeira consulta |
| `POST /pedidos` | logado | Compra individual (pagamento simulado): taxa de 12,5%, baixa o estoque e emite um ingresso por unidade |
| `GET /ingressos`, `GET /ingressos/:id` | dono do ingresso | Só os seus; o de outra pessoa responde 404 |
| `GET /usuarios/busca?q=` | logado | Busca por nome ou username (mínimo 2 caracteres) para convidar pessoas a um grupo |
| `GET /eventos`, `GET /eventos/:id` | público | Listagem paginada (`?page=1&limit=20`, máx. 100) e consulta de eventos |
| `POST /eventos` | logado | Cria um evento; quem cria vira o `DONO` dele |
| `PUT /eventos/:id` (`DONO`/`PRODUTOR`), `DELETE /eventos/:id` (`DONO`) | equipe do evento | Editar (só os campos enviados; `null` limpa os opcionais) e apagar. Evento com lotes ou pedidos não pode ser apagado (409) |
| `GET /eventos/:eventoId/lotes`, `GET /lotes/:id` | público | Lotes de um evento (preço, quantidade e disponibilidade) e um lote |
| `POST /eventos/:eventoId/lotes`, `PUT, DELETE /lotes/:id` | `DONO` ou `PRODUTOR` do evento | Criar, editar e apagar lotes. Não baixa a quantidade abaixo do vendido/reservado nem apaga lote com ingressos vendidos |
| `GET /categorias` | público | Categorias disponíveis para os eventos |
| `GET /eventos/meus` | logado | Eventos em que você tem função (dono, produtor ou porteiro) |
| `POST /eventos/:eventoId/validar` | equipe do evento | Lê o QR de um ingresso desse evento (só a equipe dele; ingresso de outro evento é recusado) |
| `GET /eventos/:eventoId/dashboard` | equipe do evento | Painel do evento (receita só para dono e produtor) |
| `GET, POST /eventos/:eventoId/equipe`, `DELETE /eventos/:eventoId/equipe/:usuarioId` | `DONO` | Aloca e remove produtores e porteiros |

> Quem vai consumir a API (o app) deve ler o guia [docs/API.md](docs/API.md): formatos de resposta, erros, permissões e tipos TypeScript.

### Autenticação

O login devolve um token JWT, que deve ser enviado nas rotas protegidas no cabeçalho `Authorization: Bearer <token>`. O token vale 1 dia (`JWT_EXPIRES_IN`) e carrega só o id do usuário: a função de cada pessoa em cada evento é lida do banco a cada requisição, então remover alguém da equipe vale na hora. Rotas protegidas sem token válido respondem 401; sem permissão, 403. O login é limitado a 10 tentativas por IP a cada 15 minutos (429).

A API **não sobe** sem `JWT_SECRET` (mínimo 32 caracteres). Gere um com:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

**Não existe administrador geral.** Quem cria um evento vira o `DONO` dele e aloca produtores e porteiros pela equipe do evento. A única permissão de conta é `podeResetarSeed`, que libera `POST /admin/resetar-seed` (nunca em produção) e só se liga direto no banco (console SQL do Neon):

```sql
UPDATE "Usuario" SET "podeResetarSeed" = true WHERE email = 'seu@email.com';
```

Campos de um evento: `titulo`, `comecaEm` (data ISO 8601, ex.: `2026-12-31T22:00:00Z`) e `enderecoId` (local de `GET /enderecos` ou criado em `POST /enderecos`) são obrigatórios; `terminaEm`, `descricao`, `imagemUrl` (http ou https) e `categoriaId` são opcionais. `terminaEm` não pode ser anterior a `comecaEm`.

A listagem de eventos devolve `{ data, page, limit, total, totalPages }`, ordenada pela data de início. `page` e `limit` inválidos respondem 400.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env     # preencha as variáveis EXPO_PUBLIC_*
npx expo start
```

Outros scripts: `npm run android`, `npm run ios`, `npm run web`, `npm run lint` e `npm run typecheck`.

`EXPO_PUBLIC_API_URL` é o endereço da API (local: `http://<IP-da-sua-máquina>:3000`; em produção: `https://groov-api.onrender.com`).

## Começando a trabalhar (passo a passo)

1. `nvm use` (Node 24).
2. Backend: `cd backend`, `npm ci`, `cp .env.example .env` (preencha `DATABASE_URL` e `JWT_SECRET`), `npx prisma migrate dev`, `npm test`.
3. Frontend: `cd frontend`, `npm ci`, `cp .env.example .env` (preencha `EXPO_PUBLIC_API_URL`), `npm run typecheck`, `npm run lint`, `npx expo start`.
4. Crie sua branch a partir da `dev` (`git checkout dev && git pull && git checkout -b feature/minha-mudanca`) e abra o PR para a `dev`.

O backend não tem script de lint: a checagem dele é `npm run typecheck` + `npm test`. Os hooks do commit rodam lint e typecheck sozinhos.

## Fluxo de contribuição

Ver [CONTRIBUTING.md](CONTRIBUTING.md) para o padrão de branches e o pipeline de CI.
