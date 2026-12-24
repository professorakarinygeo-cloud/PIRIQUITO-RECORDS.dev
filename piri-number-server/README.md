# PiriNumber — servidor Python

Servidor para teste de conectividade SMS da Piriquito Records. A biblioteca receive-sms é usada somente com número de teste autorizado pelo fornecedor. O servidor não lista números públicos nem divulga caixas de entrada, remetentes, códigos de verificação ou mensagens de terceiros; devolve somente se a frase aleatória de teste foi recebida.

## Hospedagem

Configure um serviço Python (por exemplo, Render) com diretório raiz `piri-number-server`, build `pip install -r requirements.txt` e start `gunicorn --workers 1 --threads 2 --timeout 45 --bind 0.0.0.0:$PORT app:application`. Verifique as condições e preços do provedor antes de contratar.

Variáveis privadas de ambiente:
- PIRI_AUTHORIZED_TEST_NUMBER: número internacional autorizado para teste.
- PIRI_ALLOWED_UID: UID Firebase da conta de teste autorizada.
- PIRI_PROVIDER_APPROVED: yes somente após confirmar autorização do fornecedor.
- Configure credenciais de aplicação Firebase/Google no servidor, sem colocá-las no GitHub.

Com o servidor ativo, configure a URL HTTPS em `piri-number-config.js`. O status de saúde apenas informa se a configuração está habilitada. O painel mantém o simulador enquanto a URL não estiver configurada.

A sessão dura cinco minutos; o teste é limitado a uma conta administrativa e a uma consulta a cada 20 segundos. Envie somente a frase de teste para a linha autorizada, nunca senhas ou mensagens de terceiros. Não há garantia de que o pacote de 2022 ainda seja compatível com o fornecedor.
