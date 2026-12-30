# Roadmap

- [x] Classificar clientes inativos automaticamente por campanhas e renovação, com motivo, filtro e resumo; 18 testes passaram e compilação OK.
- [ ] Conferir visualmente o filtro Inativos em Clientes: a sessão fornecida foi recusada como inválida pelo painel; depende de sessão válida na prévia.

- [x] Continuar reprodução com cache parcial no player e adicionar emergência offline embarcada somente à v2; 12 testes de política/som, 16 testes Android e cinco cenários no navegador passaram. A abertura no aparelho real continua pendente.
- [ ] Gerar e instalar a v2 com emergência offline e confirmar na TV Box: depende da geração no GitHub e do teste no aparelho.

- [x] Ajustar somente a v2: boot rápido sem duplicar tentativas, recuperação apenas após abertura estável e bloqueio após três falhas até abertura manual; 15 testes Java/manifesto passaram.
- [ ] Gerar e instalar a v2 corrigida e conferir o looping na TV Box: depende de sincronizar este código, executar Build Android APK v2 no GitHub e testar no aparelho; o arquivo disponível ainda não contém esta correção.

- [x] Implementar abertura offline com worker gerado só para /app e /player, sem cache de painel/auth/API; compilação e dois testes passaram, navegador de produção fechou e reabriu sem rede reproduzindo imagem e vídeo simulados.
- [ ] Publicar e validar abertura sem internet na TV Box após uma abertura online para baixar o aplicativo e a grade: depende de publicação e teste no aparelho.

- [x] Declarar permissão de sobreposição apenas no APK v2; testes confirmam presença única e ausência na v1, sem assumir Home.
- [ ] Gerar e instalar a v2 com sobreposição: depende de executar Build Android APK v2 no GitHub após sincronizar este código; permissão e boot precisam de teste na TV Box.

- [x] Ajustar apenas a v2 para uma tentativa de abertura um minuto após o sinal de boot, cancelada ao abrir manualmente, sem assumir a tela inicial; receptor Java passou no teste de espera, sinal e cancelamento.
- [ ] Gerar o APK v2 atualizado no GitHub e testar o boot na TV Box: depende da execução do workflow e do teste no aparelho; Android pode bloquear ou atrasar a abertura.

- [x] Criar APK v2 separado (link /apk-v2, fluxo próprio) que ignora a tecla Voltar e reabre após saída acidental, com limite de 3 tentativas a cada 10 minutos; APK atual e /apk intactos.
- [ ] Gerar a v2 no GitHub (Actions → Build Android APK v2 → Run workflow) e testar no aparelho da Start Lava: depende do solicitante.

- [x] Adicionar controle individual de som dos anúncios em vídeo, preservando o controle por TV e a rádio; nove testes passaram e três cenários foram conferidos no reprodutor com mídia simulada.
- [ ] Conferir o botão de som individual no painel autenticado: a conta do solicitante não pôde ser localizada para criar sessão; depende de login válido na prévia.

- [x] Criar configuração de rádio por TV, desligada e sem estação por enquanto; cinco testes passaram e o navegador confirmou bloqueio/liberação, volume, pausa, retomada e reconexão com áudio simulado.
- [ ] Conferir o formulário de rádio no painel autenticado: o painel não carregou com a sessão fornecida. Transmissão real depende de escolher uma rádio futuramente.

- [x] Restringir relatórios automáticos a campanhas ativas com exibições válidas, inclusive os anexados à renovação (16 testes passaram; compilação OK; sem disparar e-mails reais).

- [x] Ocultar a tela Site da lista de Telas e do Dashboard, incluindo totais e percentual online (9 testes passaram; compilação OK).

- [x] Excluir a tela de amostra Site dos números e relatórios de exibição, mantendo a reprodução (8 testes passaram; compilação OK).
- [ ] Conferir a exclusão visualmente em Telas e Dashboard: a sessão fornecida foi recusada como inválida; depende de sessão válida na prévia.

- [x] Aprimorar pastas automáticas por empresa: 8 testes passaram e os 69 anúncios foram conferidos sem perdas; painel não conferido visualmente por falta de sessão válida.

- [x] Ampliar conexão protegida com Muse para clientes, funil, finanças e gestão de mídia (19 ferramentas).
- [x] Validar permissões, confirmação de alterações e consentimento da conexão (17 testes; aprovação/recusa real com origem publicada simulada e leitura pelo MCP).
- [ ] Conferir leitura do lead no painel e retorno já autorizado: bloqueado por sessão inválida no painel local e retorno do provedor não concluído; conexão no Muse ainda precisa de teste na conta real.
- [ ] Conectar no Muse: depende de aprovação do conector na conta do solicitante e republicação.

- [x] Aplicar e validar carrossel de três fotos nas apresentações para anunciantes e parceiros.

- [x] Medir créditos, consultas, índices, armazenamento e tarefas agendadas; otimizar gargalos comprovados sem alterar exibições.
- [x] Comparar planos e tempos antes/depois e registrar os limites da economia mensurável.
- [ ] Verificar relatórios no painel autenticado: bloqueado porque a conta do solicitante não foi encontrada para criar sessão; precisa de login na prévia.

- [x] Cadastrar horários por dia da semana com dias fechados e intervalos nos pontos novos e existentes.
- [x] Aplicar horários aos relatórios manuais, PDF e relatórios semanais dos clientes.
- [x] Restringir lembretes das 9h a pontos offline abertos naquele horário.
- [x] Validar regras de funcionamento com testes e confirmar novo campo no banco.
- [ ] Conferir salvamento no painel: bloqueado pela sessão inválida; precisa de login válido na prévia.

- [x] Reproduzir consultas recusadas sem metadados de origem do navegador.
- [x] Usar consulta pública somente de leitura para clima e mercado sem enfraquecer a proteção do painel.
- [x] Verificar clima e rotação no fluxo do aplicativo com os cabeçalhos ausentes (consultas 200, clima e Ibovespa alternando; três testes passaram).
