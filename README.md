# Ticket Sales

[![CI](https://github.com/EdmarLelis/ticket-sales/actions/workflows/ci.yml/badge.svg)](https://github.com/EdmarLelis/ticket-sales/actions/workflows/ci.yml)

API de venda de ingressos em lotes limitados, com um painel que mostra vendidos e disponíveis. O foco é uma regra simples de dizer e difícil de garantir: **nunca vender mais ingressos do que o lote tem**, mesmo com dezenas de compras chegando ao mesmo tempo.

![Painel de vendas com três lotes: um esgotado, um à venda e um que ainda não abriu](docs/sales-panel.png)

## Como rodar

Você só precisa do Docker.

```bash
git clone https://github.com/EdmarLelis/ticket-sales.git
cd ticket-sales
docker compose up -d --wait
docker compose run --rm seed
```

O último comando cria um evento de exemplo. A primeira vez leva alguns minutos, porque as imagens são construídas na sua máquina.

- Painel: http://localhost:8080
- Documentação da API (Swagger): http://localhost:8080/api/docs

Para desligar, `docker compose down`. Os dados continuam salvos.

## O problema: duas pessoas, um ingresso

Resta 1 ingresso e duas compras chegam juntas. O caminho mais natural é ler quantos restam, conferir e gravar o novo valor:

| Compra A        | Compra B        | Disponíveis no banco |
| --------------- | --------------- | -------------------- |
| lê 1            |                 | 1                    |
|                 | lê 1            | 1                    |
| grava 0 e vende |                 | 0                    |
|                 | grava 0 e vende | 0                    |

Dois ingressos vendidos, um só existia. Colocar tudo numa transação não resolve sozinho: no nível de isolamento padrão do PostgreSQL, as duas transações ainda podem ler o mesmo 1 antes de qualquer uma gravar.

### A solução

A compra trava a linha do lote enquanto escolhe de onde vender, dentro da mesma transação que cria o pedido:

```sql
SELECT id FROM batches
WHERE event_id = $1
  AND available >= $2
  AND sales_start_at <= now()
  AND sales_end_at > now()
ORDER BY sales_start_at, id
LIMIT 1
FOR UPDATE
```

Quem chega depois espera a trava ser liberada, e o PostgreSQL confere a condição de novo com o valor atualizado. Se o lote esgotou, a busca passa para o próximo lote à venda. Se não há outro, a resposta é `409`.

A baixa no lote, a contagem do comprador, o pedido e os ingressos são gravados juntos. Se qualquer parte falha, tudo é desfeito.

O teste que prova isso dispara 50 compras simultâneas para 1 ingresso, contra um PostgreSQL real: 1 responde `201`, 49 respondem `409`, e o lote termina em 0.

### As outras garantias

| Situação                                 | Como é resolvida                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Clique duplo ou nova tentativa na compra | `Idempotency-Key` única no banco: a repetição devolve o mesmo pedido                              |
| Mesmo comprador em várias compras        | Contador por evento e e-mail, somado num único comando que recusa passar de 4                     |
| Dois cancelamentos ao mesmo tempo        | O status só muda se o pedido ainda está confirmado, então os ingressos voltam ao lote uma vez só  |
| Cliente envia o próprio preço            | O servidor ignora e calcula o total pelo preço do lote                                            |
| Alguém tenta cancelar o pedido de outro  | O cancelamento exige um código que só aparece na resposta da compra, comparado em tempo constante |

## Arquitetura

```mermaid
flowchart LR
  browser[Navegador] --> nginx["Nginx<br>site em React"]
  nginx -->|"/api"| api["API<br>NestJS"]
  api --> database[(PostgreSQL)]
```

Um monolito modular dentro de um monorepo:

```
apps/
  api/
    prisma/       schema e migrations
    src/
      events/     cadastro de eventos
      batches/    lotes e reserva de ingressos
      orders/     compra e cancelamento
      health/     estado da API e do banco
      common/     chave de admin, validação e formato dos erros
      config/     variáveis de ambiente validadas na inicialização
      database/   conexão com o banco
      seed/       evento de exemplo
    test/         testes de integração
  web/            painel de vendas
```

Cada módulo separa controller (HTTP), service (regra) e repository (banco). `orders` usa `batches`, que usa `events`, sempre pelo service e nunca no sentido contrário.

**Tecnologias:** TypeScript, NestJS, Prisma, PostgreSQL, Zod, Swagger, React, Vite, Jest, Docker, Nginx e GitHub Actions.

## Rotas

| Método  | Rota                                | O que faz                     | Acesso                 |
| ------- | ----------------------------------- | ----------------------------- | ---------------------- |
| `GET`   | `/api/health`                       | Estado da API e do banco      | Público                |
| `GET`   | `/api/events`                       | Lista os eventos              | Público                |
| `GET`   | `/api/events/:id`                   | Mostra um evento              | Público                |
| `POST`  | `/api/events`                       | Cria um evento                | Admin                  |
| `PATCH` | `/api/events/:id`                   | Altera um evento              | Admin                  |
| `GET`   | `/api/events/:eventId/batches`      | Lista os lotes de um evento   | Público                |
| `POST`  | `/api/events/:eventId/batches`      | Cria um lote                  | Admin                  |
| `PATCH` | `/api/batches/:id`                  | Altera nome, preço ou período | Admin                  |
| `POST`  | `/api/events/:eventId/orders`       | Compra de 1 a 4 ingressos     | Público                |
| `POST`  | `/api/orders/:orderId/cancellation` | Cancela até o evento começar  | Código de cancelamento |

As rotas de admin exigem o header `X-Admin-Key`. A compra exige o header `Idempotency-Key` com um UUID.

O arquivo [`apps/api/insomnia.json`](apps/api/insomnia.json) tem todas as rotas prontas para importar no Insomnia, com testes e os ambientes local, Docker e produção (ainda sem endereço). Preencha `admin_key` no ambiente escolhido: no Docker, com o valor padrão de `ADMIN_API_KEY` no `docker-compose.yml`; no desenvolvimento, com o valor do seu `apps/api/.env`.

## Desenvolvimento

Precisa do Node 24 e do Docker, que aqui sobe só o banco.

```bash
npm ci
cp apps/api/.env.example apps/api/.env
npm run db:up
npm run db:migrate
npm run db:seed
```

Depois, um terminal para cada um:

```bash
npm run dev:api
npm run dev:web
```

O painel abre em http://localhost:5173 e a API responde em http://localhost:3000/api.

### Testes

```bash
npm run test:e2e
```

São 82 testes de integração contra a aplicação de verdade e um banco PostgreSQL separado, criado na primeira execução. O CI roda os testes, a formatação, o lint, os tipos e o build a cada push na `main` e em cada pull request.

## Decisões técnicas

- **Trava no banco, sem fila nem Redis.** O PostgreSQL já guarda a quantidade, então é o lugar mais simples e seguro para decidir quem leva o último ingresso.
- **Compra pelo evento, não pelo lote.** O servidor escolhe o lote e o preço. Quando um lote esgota, o próximo passa a vender sem ninguém intervir.
- **Código de cancelamento calculado, não guardado.** É um HMAC do id do pedido com um segredo do servidor. Repetir a compra devolve o mesmo código, e um vazamento do banco não permite cancelar pedidos.
- **Limite por e-mail, não por CPF.** Sem login, um CPF válido é fácil de gerar e seria mais um dado pessoal para proteger.
- **Testes contra um banco real.** Trava, transação e chave única só podem ser provadas no PostgreSQL. Um mock passaria mesmo com o código errado.

## Limitações conhecidas

- Não há pagamento: o pedido já nasce confirmado.
- Não há reserva temporária: o ingresso só sai do lote quando a compra é concluída.
- O painel só mostra as vendas. Comprar e cancelar é pela API.
- O limite de 4 ingressos usa o e-mail, então quem usa vários e-mails passa dele.
- Há uma única chave de admin, sem usuários nem registro de quem alterou o quê.
- O código de cancelamento não é enviado por e-mail. Trocar `CANCELLATION_CODE_SECRET` invalida os códigos já entregues.
- Compras do mesmo lote esperam a vez uma da outra. Isso garante a contagem, mas limita a velocidade num evento muito disputado.
- Não há limite de requisições por cliente.
- O painel não tem testes automatizados.
- Os valores padrão do Docker Compose são públicos e servem só para uso local. Para publicar, troque a senha do banco, `ADMIN_API_KEY` e `CANCELLATION_CODE_SECRET`.
