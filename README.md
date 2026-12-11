# SMART LIGHT — IFPA Campus Bragança

Dashboard web responsivo, com navegação por áreas, cartões de estado, monitoramento PIR, controle da iluminação, automação, histórico e configurações MQTT. A organização visual foi inspirada no dashboard de referência ESP32 Control do IFPA, sem copiar sua implementação. Painel web estático para monitoramento do ESP32 SMART LIGHT 2.0. Desenvolvido em HTML, CSS e JavaScript, com MQTT.js via WebSocket e publicação no GitHub Pages.

## Estrutura

- `index.html` — estrutura e telas do painel.
- `styles.css` — identidade visual e layout responsivo.
- `app.js` — conexão MQTT, inscrições, interpretação de payloads e comandos.
- `assets/favicon.svg` — ícone da aplicação.

A logomarca do IFPA é carregada do site de referência do Campus. Para garantir disponibilidade independente do site externo, baixe a imagem oficial e coloque-a em `assets/logo-ifpa-oficial.png`, alterando o `src` da imagem no `index.html` para esse caminho relativo.

## Compatibilidade com o firmware enviado

O firmware do ESP32 usa TCP MQTT em `broker.hivemq.com:1883`. O navegador não pode abrir TCP MQTT diretamente: o painel usa MQTT sobre WebSocket seguro (WSS), no listener público HiveMQ `broker.hivemq.com:8884/mqtt`.

| Dado | Tópico | Payload esperado |
|---|---|---|
| PIR | `smartlight/equipe01/sensor` | `1` ou `0` |
| Estado da lâmpada | `smartlight/equipe01/lampada/estado` | `LIGADO` ou `DESLIGADO` |
| Comando da lâmpada | `smartlight/equipe01/lampada/comando` | `LIGAR`, `DESLIGAR` ou `AUTO` |
| Disponibilidade ESP32 | `smartlight/equipe01/status` | `ONLINE` ou `OFFLINE` |
| Tempo de permanência | `smartlight/equipe01/lampada/tempo` | número inteiro de `1` a `3600` segundos |
| Modo | `smartlight/equipe01/lampada/modo` | `AUTOMATICO` ou `MANUAL` |

O campo “Identificação do dispositivo” representa o segmento `equipe01` no conjunto de tópicos, e não o `clientID` MQTT literal do firmware. Para usar outro grupo, o firmware e o painel precisam usar exatamente o mesmo prefixo de tópico.

### Comandos enviados pelo painel

- Ligar: publica `LIGAR` em `.../lampada/comando`.
- Desligar: publica `DESLIGAR` em `.../lampada/comando`.
- Automático: publica `AUTO` em `.../lampada/comando`.
- Temporizador: publica o número de segundos em `.../lampada/tempo`.

O painel não altera o estado da lâmpada otimisticamente. Ele espera a confirmação do tópico de estado publicada pelo ESP32.

## Como testar localmente

1. Extraia a pasta do projeto.
2. Abra um terminal dentro dela e inicie um servidor estático, por exemplo `python -m http.server 8000`.
3. Acesse `http://localhost:8000`.
4. Na tela “Conexão MQTT”, use host `broker.hivemq.com`, porta `8884`, protocolo `WSS`, caminho `/mqtt`, usuário e senha vazios e identificador `equipe01`.
5. Clique em “Conectar ao broker”. O navegador deve mostrar “Broker conectado” e as inscrições nos tópicos.
6. Ligue o ESP32 à mesma internet, configure no firmware o Wi-Fi real e mantenha `mqtt_server = "broker.hivemq.com"` e `mqtt_port = 1883`.
7. Verifique no painel se chegam os tópicos sensor, estado, modo, tempo e status.

## Publicar no GitHub Pages

1. Crie um repositório GitHub (por exemplo, `smart-light`).
2. Envie `index.html`, `styles.css`, `app.js`, `README.md` e a pasta `assets/` para a raiz do repositório.
3. Abra **Settings → Pages**.
4. Em **Build and deployment**, escolha **Deploy from a branch**, selecione `main` e `/ (root)` e salve.
5. Aguarde a publicação e abra a URL apresentada pelo GitHub Pages.
6. Em produção HTTPS, mantenha o protocolo `WSS` (não use `WS`, pois o navegador bloqueará conteúdo inseguro).

## Segurança e limitações

- `broker.hivemq.com` é um broker público compartilhado, adequado somente a testes e demonstrações acadêmicas. Os tópicos não são privados; qualquer pessoa pode publicar ou assinar tópicos conhecidos. Não envie informações pessoais ou segredos.
- O firmware fornecido usa MQTT sem TLS (`1883`) e o broker público. Para uma implantação mais segura, use um broker privado, credenciais individuais e TLS no ESP32 e no navegador.
- O usuário e senha digitados no painel são usados somente na conexão atual e não são salvos no `localStorage`.
- O painel mantém o histórico apenas em memória durante a sessão atual.
- A biblioteca MQTT.js é carregada por CDN; é necessária conexão com a internet para carregar a biblioteca e as fontes.
- O painel não consegue confirmar a presença física de um ESP32 apenas porque o broker está conectado. O status do dispositivo vem do tópico `.../status` publicado pelo firmware e pelo Last Will `OFFLINE`.
- O broker público pode limitar ou interromper conexões; reconexão automática é configurável no painel.
- O firmware fornecido não implementa um comando literal `MANUAL`: ele muda para `MANUAL` como efeito colateral dos comandos `LIGAR` e `DESLIGAR`. O painel respeita esse comportamento e não publica um comando inventado.

## Validação realizada nesta entrega

A estrutura e os scripts foram revisados estaticamente. A conexão real depende de rede, disponibilidade do broker e ESP32 ativo com Wi-Fi configurado. Não foi possível validar uma sessão MQTT real nem o hardware nesta geração. Não há modo de demonstração habilitado nesta versão; os indicadores só refletem mensagens MQTT recebidas.
