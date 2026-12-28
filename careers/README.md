# Piriquito Careers — ativação e administração

A página pública é `/careers/`. As dez áreas são manifestações de interesse, não vagas de emprego abertas. Não há contratação, atribuição de tarefas, valor prometido, nem concessão de acesso ao painel de artistas.

## Antes de ativar candidaturas

1. Um responsável legal adulto deve confirmar a finalidade, o aviso de privacidade, o prazo de retenção e a adequação do processo antes de coletar dados. Defina um prazo de retenção e faça revisões periódicas/exclusões; não há expiração automática neste código.
2. No projeto Firebase existente `piriquito-records-9de28`, habilite o login por e-mail/senha, verifique domínios autorizados e publique o conteúdo atualizado de `firestore.rules` (Firestore Database → Rules → Publish). Não substitua alterações externas mais recentes sem revisão. A publicação no GitHub não publica regras do Firebase.
3. No Firestore, crie `careersConfig/public` com o campo booleano `applicationsEnabled: false`. Ausência do documento também mantém inscrições fechadas.
4. Para um administrador adulto autorizado: obtenha o UID de sua conta Firebase Authentication já verificada. Crie `careersAdmins/{UID}` com um campo booleano `active: true` (altere para false ou remova o documento para revogar). Nunca coloque dados de candidatos ou credenciais no GitHub.
5. Teste com duas contas não administrativas verificadas e uma administrativa. Confirme que o usuário não autenticado não pode gravar/listar candidaturas, que um candidato não lê registros de outro, que não pode alterar seu status, que apenas administrador decide e que retirar uma candidatura apaga o documento. Teste também a revogação do administrador e a regra de fechamento das inscrições. Use dados fictícios apenas; apague-os após os testes.
6. Apenas depois de concluir a validação de segurança e privacidade, altere `careersConfig/public.applicationsEnabled` para `true` no console. A página envia uma candidatura por conta de e-mail verificado. Para fechar inscrições novamente, use `false`.

## Fluxo

O candidato entra ou cria conta, verifica e-mail, escolhe uma área e envia nome, e-mail, apresentação e consentimento. Pode ver a situação e excluir o próprio registro. O administrador autorizado entra na mesma página e filtra, aprova para o banco, não seleciona, reabre ou exclui. A aprovação não cria vínculo empregatício nem envia promessa de remuneração; não há envio automático de e-mail de decisão. As contas são do Firebase existente, sem papel automático de funcionário.

A página usa Firebase SDK via CDN, assim como o site existente. Nenhum novo servidor é necessário. As regras devem ser testadas no emulador ou console antes de habilitar dados reais.