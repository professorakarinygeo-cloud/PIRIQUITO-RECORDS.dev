# Plataformas de música de código aberto

Integrações externas à Piriquito Records; não hospedar uma nova plataforma musical.

| Destino | Código | Estado |
|---|---|---|
| Audius | https://github.com/AudiusProject | Fluxo existente no index.html |
| Mirlo | https://github.com/funmusicplace/mirlo | REST API e OAuth disponíveis; aprovação do cliente, teste de acesso e implementação de upload pendentes |
| Funkwhale / Open Audio | https://dev.funkwhale.audio/funkwhale/funkwhale | Instância de terceiros; validar conta, licença, autorização de publicação comercial e API disponível nessa instância |
| Rauversion | https://github.com/rauversion/rauversion | Upload no site; API externa e preço não confirmados |
| Bandwagon | https://github.com/EmissarySocial/bandwagon | Publicação no site; API externa e preço não confirmados |

Os links de publicação externa e a cópia de metadados estão no painel. Não enviam arquivos, nem contam como distribuição automática. O botão existente continua enviando apenas ao Audius e Audio.com.

Mirlo: a página integrations/mirlo/ prepara OAuth com PKCE e documento público de cliente. Abra no domínio canônico, solicite autorização e aprovação na instância. Nenhum token é persistido. Não publicar nem divulgar como integração operacional até testar credenciais, CORS, permissões e criação/transferência de faixas, capas e metadados com uma conta autorizada. Referências: https://docs.mirlo.space/api/ e https://docs.mirlo.space/api/oauth.

Funkwhale: https://docs.funkwhale.audio/developer/api/ (v1 estável, v2 em desenvolvimento); https://docs.funkwhale.audio/user/channels/artist/upload.html. Confirmar a versão implantada antes de criar um conector.

Não cobrar ou prometer redistribuição comercial nessas plataformas sem validar termos e autorização de cada artista. Código aberto não implica API hospedada gratuita.
