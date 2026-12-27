# Preparador de lançamentos (DDEX em desenvolvimento)

Ferramenta estática, sem dependências externas, incorporada ao painel de artistas. Abre em `/ddex/` e prepara um arquivo ZIP local com `metadata.json`, um rascunho XML inspirado no ERN 4.3.1, os arquivos originais e instruções do ambiente de teste. Não armazena mídia no GitHub, não faz upload e não entrega músicas a serviços externos.

**Escopo:** captura de metadados de lançamento e faixas, conferência sintática de ISRC, dígito verificador UPC/EAN, referência a arquivos, declaração de direitos, pacote de teste. O texto do formulário de licenciamento deve refletir esse estágio: implementação em desenvolvimento, não um feed ativo.

**Antes de produção:** confirmar licença DDEX e DPID do remetente, obter requisitos e credenciais do parceiro por canal oficial, definir versão e perfis ERN, implementar validação XSD e regras de perfil, aprimorar créditos e metadados técnicos, verificar direitos e identificadores, configurar transporte autenticado em backend seguro, homologar com o DSP, e implementar processamento de confirmações, retries e log de entrega. Não incluir segredos neste repositório público.

Referências: https://ddex.net/standards-2023/release-delivery/ e https://kb.ddex.net/general-implementation-guidance/licensing-the-standards/.

Teste das funções puras: `node --test ddex/core.test.mjs` a partir da raiz.

## Certificados internos PR

Cada XML de teste efetivamente gerado (prévia ou ZIP) recebe um número PR de 24 dígitos aleatórios e um certificado PDF com o SHA-256 do XML, dados do lançamento, erros, alertas e pendências. O ZIP inclui o certificado. Se a pré-validação impedir a geração, a interface apresenta os erros sem emitir um falso certificado. A consulta é local, via IndexedDB, e permite baixar novamente XML e PDF; não é uma verificação pública ou uma certificação oficial. Guarde os arquivos baixados.

## Emissão via catálogo do artista

Na seção inicial de `/ddex/`, artistas autenticados selecionam seus próprios lançamentos registrados. O site consulta a coleção `releases` com filtro pelo UID e combina os resultados com os originais guardados em IndexedDB durante a seleção ou envio de um novo lançamento. A consulta não modifica o catálogo e não envia arquivos para servidores adicionais. Os originais locais ficam no mesmo navegador/dispositivo e não são sincronizados; armazenamento indisponível, cache apagado ou lançamentos antigos poderão impedir a recuperação. O sistema pode tentar recuperar metadados e a imagem de uma publicação Audius vinculada ao titular do registro. Nunca baixa áudio externo; usa somente arquivos originais selecionados pelo usuário. Os metadados ID3 de MP3 são lidos quando disponíveis. Códigos, créditos, direitos e dados ausentes são relatados no certificado PR. O ZIP de rascunho contém somente arquivos disponíveis e os dados conhecidos, sem criar códigos artificiais, e não serve para entrega em produção.

Testes: `node --test ddex/core.test.mjs ddex/certificates.test.mjs ddex/catalog.test.mjs ddex/catalog-core.test.mjs`.