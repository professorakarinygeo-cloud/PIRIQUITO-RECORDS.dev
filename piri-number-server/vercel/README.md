# PiriNumber / Vercel

API privada de teste pessoal para o painel Piriquito Records. O servidor recusa testes reais por padrão. Ative somente após autorização explícita do fornecedor e com linha de teste autorizada. Nunca exibe a caixa pública de mensagens.

Variáveis privadas: PIRI_PROVIDER_APPROVED (yes somente com autorização), PIRI_AUTHORIZED_TEST_NUMBER, PIRI_ALLOWED_UID, PIRI_FIREBASE_CREDENTIALS_JSON (credencial de serviço do projeto Firebase correto). Não inserir credenciais no GitHub. Configure regras Firestore para negar acesso direto de clientes à coleção pirinumber_private_test; apenas o servidor deve ter acesso. A API usa transações persistentes para controlar sessões e intervalos entre consultas. O modo teste não é uma oferta comercial.
