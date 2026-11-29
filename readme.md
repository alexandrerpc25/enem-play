# ENEM Play

Plataforma de estudos para o ENEM. O aluno encontra videoaulas do YouTube separadas por matéria, busca por assunto, assiste dentro da própria página e marca o que já viu. Qualquer pessoa pode cadastrar novos vídeos e matérias.

**Integrantes:** _(preencher com os nomes do trio)_
**Link do sistema em produção:** _(colar o link do Render)_

## Tecnologias

- Node.js + Express (API)
- Supabase (PostgreSQL na nuvem)
- HTML, CSS e JavaScript puro (interface, servida pelo próprio Express)

## Como rodar

1. Instale o [Node.js](https://nodejs.org) 18 ou mais novo.
2. Clone o repositório e instale as dependências:
   ```bash
   npm install
   ```
3. No [Supabase](https://supabase.com), crie um projeto, abra o **SQL Editor** e rode o conteúdo de `sql/schema.sql`. Ele cria as tabelas e já cadastra as matérias do ENEM.
4. Copie o `.env.example` para `.env` e preencha:
   ```
   SUPABASE_URL=...   (Project Settings > API > Project URL)
   SUPABASE_KEY=...   (Project Settings > API > service_role)
   ```
   A chave `service_role` fica só no servidor. Não coloque ela no front nem suba o `.env` pro GitHub (ele já está no `.gitignore`).
5. Inicie:
   ```bash
   npm start
   ```
   Abra http://localhost:3000.

## Publicando no Render (diferencial)

1. Suba o projeto pro GitHub.
2. No Render, crie um **Web Service** apontando pro repositório.
3. Build command: `npm install` | Start command: `npm start`.
4. Em **Environment**, cadastre `SUPABASE_URL` e `SUPABASE_KEY`.

## Regras de negócio

- Link do YouTube inválido: `400`.
- Título vazio, matéria não informada ou matéria inexistente: `400`.
- Mesmo vídeo cadastrado duas vezes: `409`.
- Matéria com nome repetido: `409`.
- Não é possível excluir uma matéria que tenha vídeos: `409`.
- Registro que não existe: `404`.

## Endpoints

Todas as rotas começam com `/api`. Erros voltam no formato `{ "erro": "mensagem" }`.

### Matérias

| Método | Rota | Descrição | Exemplo de corpo | Exemplo de resposta |
|---|---|---|---|---|
| GET | `/api/materias` | Lista todas as matérias | — | `200` `[{"id":1,"nome":"Matemática","cor":"#2563eb"}]` |
| GET | `/api/materias/:id` | Busca uma matéria | — | `200` `{"id":1,"nome":"Matemática","cor":"#2563eb"}` / `404` |
| POST | `/api/materias` | Cria uma matéria | `{"nome":"Sociologia","cor":"#0ea5e9"}` | `201` `{"id":9,"nome":"Sociologia","cor":"#0ea5e9"}` / `400` / `409` |
| PUT | `/api/materias/:id` | Atualiza nome e cor | `{"nome":"Sociologia","cor":"#0284c7"}` | `200` `{"id":9,"nome":"Sociologia","cor":"#0284c7"}` / `404` / `409` |
| DELETE | `/api/materias/:id` | Exclui uma matéria sem vídeos | — | `204` sem corpo / `404` / `409` `{"erro":"Não dá pra excluir: essa matéria tem 3 vídeo(s) cadastrado(s)"}` |

### Vídeos

| Método | Rota | Descrição | Exemplo de corpo | Exemplo de resposta |
|---|---|---|---|---|
| GET | `/api/videos` | Lista vídeos. Filtros opcionais: `?materia=id`, `?busca=texto`, `?assistido=true` | — | `200` `[{"id":1,"titulo":"Função do 1º grau","youtube_id":"dQw4w9WgXcQ","assistido":false,"materias":{"id":1,"nome":"Matemática","cor":"#2563eb"}}]` |
| GET | `/api/videos/:id` | Busca um vídeo | — | `200` objeto do vídeo / `404` `{"erro":"Vídeo não encontrado"}` |
| POST | `/api/videos` | Cadastra um vídeo | `{"titulo":"Função do 1º grau","url":"https://youtu.be/dQw4w9WgXcQ","assunto":"Funções","canal":"Canal X","materia_id":1}` | `201` objeto do vídeo / `400` `{"erro":"Link do YouTube inválido"}` / `409` `{"erro":"Esse vídeo já foi cadastrado"}` |
| PUT | `/api/videos/:id` | Edita título, assunto, canal e matéria (o link não muda) | `{"titulo":"Novo título","assunto":"Funções","canal":"Canal X","materia_id":1}` | `200` objeto atualizado / `400` / `404` |
| PATCH | `/api/videos/:id/assistido` | Marca ou desmarca como assistido (sem corpo, inverte o valor atual) | `{"assistido":true}` (opcional) | `200` objeto atualizado / `404` |
| DELETE | `/api/videos/:id` | Exclui um vídeo | — | `204` sem corpo / `404` |

O arquivo `requests.http` tem todas essas chamadas prontas, incluindo os casos de erro (400, 404 e 409), pra usar no VS Code com REST Client ou no Thunder Client.

## Estrutura

```
server.js            ponto de entrada do Express
src/db.js            conexão com o Supabase
src/erros.js         tratamento de erros e leitura do :id
src/youtube.js       extrai o id do vídeo a partir do link
src/rotas/           rotas de materias e videos
sql/schema.sql       tabelas e dados iniciais
public/              interface (html, css e js)
requests.http        testes da API
```
