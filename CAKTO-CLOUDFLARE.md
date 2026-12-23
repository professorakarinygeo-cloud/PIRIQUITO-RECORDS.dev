# Backend de pagamentos da Piriquito Records

Este Worker mantém o Client Secret da Cakto fora do site público.

## Secrets obrigatórios no Cloudflare

No Worker, abra **Settings → Variables and Secrets → Add** e crie como **Secret**:

- `CAKTO_CLIENT_ID`
- `CAKTO_CLIENT_SECRET`

Não coloque os valores neste repositório.

## Publicar

No Cloudflare Workers:

1. Crie um Worker chamado `piriquito-records-payments`.
2. Use o arquivo `cloudflare-worker.js` deste repositório.
3. Adicione os dois Secrets acima.
4. Publique.
5. Copie a URL `https://...workers.dev`.

O site deverá usar essa URL como backend. As rotas já preparadas são:

- `GET /health`
- `GET /products`
- `POST /payment-links`
- `POST /payment`

A Cakto exige OAuth2 e escopos compatíveis com a operação. Para criar cobranças, a chave precisa ter `read`, `write` e `payments`; para criar links, `read`, `write`, `payment_links_read` e `payment_links_write`.

