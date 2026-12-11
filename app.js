(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const state = {
    client: null,
    brokerConnected: false,
    deviceStatus: null,
    sensor: null,
    lamp: null,
    mode: null,
    seconds: null,
    messages: 0,
    events: [],
    lastMotion: null,
    lastSensorChange: null,
    statusTimer: null,
    subscribedTopics: [],
    demo: false
  };

  const pages = {
    inicio: 'Visão geral', sensor: 'Sensor PIR', lampada: 'Iluminação',
    automacao: 'Automação', historico: 'Histórico', config: 'Conexão MQTT'
  };
  let topics = {};
  let statusCheckToken = 0;
  const STATUS_WAIT_MS = 8000;
  const topicNames = {
    sensor: 'Sensor PIR · leitura',
    lampState: 'Lâmpada · estado',
    lampCommand: 'Lâmpada · comando',
    status: 'ESP32 · disponibilidade',
    time: 'Temporizador · segundos',
    mode: 'Automação · modo'
  };

  function currentDeviceId() {
    return $('device-id').value.trim() || 'equipe01';
  }

  function buildTopics() {
    const root = `smartlight/${currentDeviceId()}`;
    topics = {
      sensor: `${root}/sensor`,
      lampState: `${root}/lampada/estado`,
      lampCommand: `${root}/lampada/comando`,
      status: `${root}/status`,
      time: `${root}/lampada/tempo`,
      mode: `${root}/lampada/modo`
    };
    $('topic-list').innerHTML = Object.entries(topics)
      .map(([key, value]) => `<div class="topic-item"><span>${topicNames[key]}</span><code>${escapeHtml(value)}</code></div>`)
      .join('');
    $('topic-sensor-display').textContent = topics.sensor;
    $('topic-command-display').textContent = topics.lampCommand;
  }

  function toast(message, error = false) {
    const el = document.createElement('div');
    el.className = 'toast' + (error ? ' error' : '');
    el.textContent = message;
    $('toast-region').appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  function log(title, detail = '') {
    state.events.unshift({ title, detail, time: new Date() });
    state.events = state.events.slice(0, 100);
    renderEvents();
  }

  function renderEvents() {
    const html = state.events.map(event =>
      `<div class="event-row"><span class="event-dot"></span><div><b>${escapeHtml(event.title)}</b><small>${escapeHtml(event.detail)}</small></div><time>${event.time.toLocaleTimeString('pt-BR')}</time></div>`
    ).join('');
    $('recent-events').innerHTML = html || '<div class="empty-state">Aguardando mensagens MQTT do ESP32.</div>';
    $('full-events').innerHTML = html || '<div class="empty-state">Nenhuma mensagem recebida ainda.</div>';
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }

  function clearStatusTimer() {
    if (state.statusTimer) clearTimeout(state.statusTimer);
    state.statusTimer = null;
  }

  function isDeviceOnline() {
    return state.brokerConnected && state.deviceStatus === 'ONLINE';
  }

  function updateControls() {
    const brokerUp = state.brokerConnected;
    const deviceUp = isDeviceOnline();
    $('connect-button').disabled = brokerUp;
    $('disconnect-button').disabled = !brokerUp;
    $('device-id').disabled = brokerUp;

    // Controles que publicam comandos só ficam ativos após ONLINE confirmado.
    ['btn-on', 'btn-off', 'btn-auto', 'btn-on-page', 'btn-off-page',
      'mode-auto', 'timer-range', 'timer-input', 'save-timer']
      .forEach(id => { $(id).disabled = !deviceUp; });

    $('control-hint').textContent = deviceUp
      ? 'ESP32 confirmado ONLINE. Comandos reais habilitados.'
      : brokerUp
        ? 'Broker conectado; aguardando confirmação ONLINE do ESP32.'
        : 'Conecte ao broker e aguarde a confirmação do ESP32 para habilitar os comandos.';
  }

  function setBrokerConnected(value) {
    state.brokerConnected = value;
    $('connection-label').textContent = value ? 'Broker conectado' : 'Broker desconectado';
    $('connection-pill').querySelector('.pulse-dot').classList.toggle('online', value);
    $('config-tag').textContent = value ? 'CONECTADO' : 'DESCONECTADO';
    $('config-tag').classList.toggle('good', value);
    updateControls();
  }

  function setSensor(value) {
    state.sensor = value;
    const known = value === 0 || value === 1;
    const detected = value === 1;
    if (known && state.lastSensorChange === null) state.lastSensorChange = new Date();
    if (known) {
      if (detected) {
        state.lastMotion = new Date();
        $('last-motion').textContent = state.lastMotion.toLocaleTimeString('pt-BR');
      }
    } else {
      state.lastSensorChange = null;
      state.lastMotion = null;
      $('last-motion').textContent = '—';
    }

    const label = !known ? '—' : detected ? 'Movimento' : 'Sem movimento';
    $('overview-motion').textContent = !known ? '—' : detected ? 'Detectado' : 'Ausente';
    $('motion-caption').textContent = !known ? 'Aguardando dados do ESP32' : detected ? 'Presença identificada pelo PIR' : 'Nenhuma presença identificada';
    $('pir-foot').textContent = known ? label : 'Sem leitura';
    $('pir-mark').className = 'status-mark ' + (detected ? 'on' : '');
    $('sensor-label').textContent = label;
    $('presence-state').textContent = !known ? 'Aguardando sensor' : detected ? 'Movimento detectado' : 'Sem movimento';
    $('presence-state').classList.toggle('detected', detected);
    $('presence-caption').textContent = !known ? 'Conecte um ESP32 válido para receber telemetria.' : detected ? 'O sensor PIR está enviando sinal de presença.' : 'O sensor está aguardando uma nova detecção.';
    $('sensor-state-large').textContent = !known ? 'Sem informação' : detected ? 'Movimento detectado' : 'Sem movimento';
    $('sensor-explanation').textContent = !known ? 'Aguardando uma leitura válida do sensor PIR.' : detected ? 'O ESP32 recebeu nível lógico HIGH no pino do sensor PIR.' : 'O ESP32 recebeu nível lógico LOW no pino do sensor PIR.';
    $('sensor-last-change').textContent = state.lastSensorChange ? state.lastSensorChange.toLocaleString('pt-BR') : '—';
    ['overview-radar', 'sensor-radar'].forEach(id => $(id).classList.toggle('detected', detected));
    $('sensor-radar-center').textContent = detected ? '●' : known ? '·' : '—';
    $('radar-center').textContent = detected ? '●' : known ? '·' : '—';
  }

  function setLamp(value) {
    state.lamp = value;
    const on = value === 'LIGADO';
    const known = value === 'LIGADO' || value === 'DESLIGADO';
    $('overview-lamp').textContent = on ? 'Ligada' : value === 'DESLIGADO' ? 'Desligada' : '—';
    $('lamp-foot').textContent = known ? value : 'Sem leitura';
    $('lamp-mark').className = 'status-mark ' + (on ? 'on' : value === 'DESLIGADO' ? 'off' : '');
    $('lamp-tag').textContent = known ? value : 'SEM DADOS';
    $('lamp-tag').classList.toggle('good', on);
    $('lamp-state-large').textContent = on ? 'Lâmpada acesa' : value === 'DESLIGADO' ? 'Lâmpada apagada' : 'Sem informação';
    $('lamp-page-state').textContent = $('lamp-state-large').textContent;
    $('bulb-wrap').classList.toggle('lit', on);
    $('bulb-wrap-page').classList.toggle('lit', on);
  }

  function setMode(value) {
    state.mode = value;
    const automatic = value === 'AUTOMATICO';
    $('overview-mode').textContent = value === 'AUTOMATICO' ? 'Automático' : value === 'MANUAL' ? 'Manual' : '—';
    $('mode-label').textContent = value || '—';
    $('mode-foot').textContent = value || 'Aguardando leitura';
    $('mode-auto').classList.toggle('selected', automatic);
    $('mode-manual').classList.toggle('selected', value === 'MANUAL');
  }

  function setDevice(value) {
    state.deviceStatus = value;
    const online = value === 'ONLINE';
    $('overview-device').textContent = online ? 'Online' : value === 'OFFLINE' ? 'Offline' : value === 'NOT_FOUND' ? 'Não encontrado' : '—';
    $('device-caption').textContent = currentDeviceId();
    $('device-foot').textContent = value || 'Aguardando status';
    $('device-mark').className = 'status-mark ' + (online ? 'on' : value === 'OFFLINE' ? 'off' : '');
    $('side-device').textContent = currentDeviceId().toUpperCase();
    $('side-status').textContent = online ? 'ESP32 online' : value === 'OFFLINE' ? 'ESP32 offline' : state.brokerConnected ? 'ESP32 não encontrado' : 'Desconectado';
    $('side-dot').classList.toggle('online', online);
    updateControls();
  }

  function clearDeviceReadings(reason) {
    setSensor(null);
    setLamp(null);
    setMode(null);
    state.seconds = null;
    $('timer-range').value = 30;
    $('timer-input').value = 30;
    $('timer-value').textContent = '30';
    if (reason) log('Leituras do ESP32 limpas', reason);
  }

  function startStatusWait() {
    clearStatusTimer();
    const token = ++statusCheckToken;
    state.statusTimer = setTimeout(() => {
      if (token !== statusCheckToken || !state.brokerConnected || state.deviceStatus === 'ONLINE' || state.deviceStatus === 'OFFLINE') return;
      setDevice('NOT_FOUND');
      clearDeviceReadings('Nenhum status ONLINE/OFFLINE recebido no tópico esperado.');
      toast('Broker conectado, mas nenhum status do ESP32 foi recebido para esta identificação.', true);
      log('ESP32 não encontrado', `Sem resposta em ${topics.status}`);
    }, STATUS_WAIT_MS);
  }

  function handleDeviceStatus(message) {
    if (message === 'ONLINE') {
      clearStatusTimer();
      const wasOnline = state.deviceStatus === 'ONLINE';
      setDevice('ONLINE');
      if (!wasOnline) {
        clearDeviceReadings('Aguardando as leituras atuais do dispositivo.');
        log('ESP32 ONLINE', `Status confirmado em ${topics.status}`);
      }
      return;
    }
    if (message === 'OFFLINE') {
      clearStatusTimer();
      setDevice('OFFLINE');
      clearDeviceReadings('O ESP32 publicou OFFLINE ou o broker entregou o Last Will.');
      log('ESP32 OFFLINE', `Status recebido em ${topics.status}`);
      return;
    }
    log('Status MQTT inválido', message);
  }

  function handleMessage(topic, payload) {
    const message = payload.toString().trim();
    state.messages++;
    $('message-count').textContent = state.messages;
    $('last-update').textContent = `${new Date().toLocaleTimeString('pt-BR')} · ${topic}`;

    if (topic === topics.status) {
      handleDeviceStatus(message);
      return;
    }

    // Nunca aceitar telemetria nem atualizar a lâmpada antes da confirmação ONLINE.
    if (!isDeviceOnline()) {
      log('Mensagem ignorada: ESP32 não confirmado', `${topic} · ${message}`);
      return;
    }

    if (topic === topics.sensor) {
      if (message === '1' || message === '0') {
        const next = Number(message);
        if (state.sensor !== next) {
          state.lastSensorChange = new Date();
          if (next === 1) {
            state.lastMotion = new Date();
            $('last-motion').textContent = state.lastMotion.toLocaleTimeString('pt-BR');
          }
          log(next === 1 ? 'Movimento detectado' : 'Sem movimento', `${topics.sensor} · payload ${message}`);
        }
        setSensor(next);
      } else log('Payload inválido no sensor', message);
    } else if (topic === topics.lampState) {
      if (message === 'LIGADO' || message === 'DESLIGADO') {
        if (state.lamp !== message) log(`Lâmpada ${message.toLowerCase()}`, `${topics.lampState} · confirmação do ESP32`);
        setLamp(message);
      } else log('Payload inválido na lâmpada', message);
    } else if (topic === topics.mode) {
      if (message === 'AUTOMATICO' || message === 'MANUAL') setMode(message);
      else log('Modo desconhecido', message);
    } else if (topic === topics.time) {
      const seconds = Number(message);
      if (/^\d+$/.test(message) && Number.isInteger(seconds) && seconds >= 1 && seconds <= 3600) {
        state.seconds = seconds;
        $('timer-range').value = seconds;
        $('timer-input').value = seconds;
        $('timer-value').textContent = seconds;
        log('Temporizador sincronizado', `${seconds} segundos`);
      } else log('Tempo recebido fora do intervalo', message);
    }
  }

  function subscribeToDeviceTopics(client) {
    const subscriptions = [topics.sensor, topics.lampState, topics.status, topics.time, topics.mode];
    state.subscribedTopics = subscriptions.slice();
    client.subscribe(subscriptions, { qos: 0 }, error => {
      if (error) {
        toast(`Falha ao assinar tópicos: ${error.message}`, true);
        log('Falha nas inscrições MQTT', error.message);
        return;
      }
      log('Inscrições MQTT ativas', `${subscriptions.length} tópicos monitorados`);
      startStatusWait();
    });
  }

  function connect() {
    if (!window.mqtt) {
      toast('Biblioteca MQTT não carregou. Verifique sua conexão com a internet.', true);
      return;
    }
    if (state.client) {
      try { state.client.end(true); } catch (error) { /* encerramento best-effort */ }
      state.client = null;
    }

    buildTopics();
    setDevice(null);
    clearDeviceReadings();
    const host = $('broker-host').value.trim().replace(/^wss?:\/\//, '').replace(/\/$/, '');
    const port = Number($('broker-port').value);
    const protocol = $('broker-protocol').value;
    const path = $('broker-path').value.startsWith('/') ? $('broker-path').value : `/${$('broker-path').value}`;

    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
      toast('Informe host e porta válidos.', true);
      return;
    }
    if (location.protocol === 'https:' && protocol === 'ws') {
      toast('GitHub Pages usa HTTPS: selecione WSS para evitar conteúdo inseguro.', true);
      return;
    }

    const url = `${protocol}://${host}:${port}${path}`;
    const clientId = `smartlight_web_${Math.random().toString(16).slice(2, 12)}`;
    toast(`Conectando a ${url}…`);
    $('connect-button').disabled = true;
    const options = {
      clientId, clean: true, connectTimeout: 10000, keepalive: 30,
      reconnectPeriod: $('auto-reconnect').checked ? 3000 : 0
    };
    const username = $('mqtt-user').value.trim();
    const password = $('mqtt-password').value;
    if (username) options.username = username;
    if (password) options.password = password;

    try {
      state.client = mqtt.connect(url, options);
    } catch (error) {
      $('connect-button').disabled = false;
      toast(`Não foi possível iniciar conexão: ${error.message}`, true);
      return;
    }

    const client = state.client;
    client.on('connect', () => {
      if (client !== state.client) return;
      setBrokerConnected(true);
      setDevice(null);
      clearDeviceReadings();
      toast('Conectado ao broker. Aguardando confirmação do ESP32…');
      subscribeToDeviceTopics(client);
    });
    client.on('message', (topic, payload) => {
      if (client === state.client) handleMessage(topic, payload);
    });
    client.on('reconnect', () => {
      if (client !== state.client) return;
      clearStatusTimer();
      setBrokerConnected(false);
      setDevice(null);
      clearDeviceReadings('Conexão MQTT em recuperação.');
      $('connection-label').textContent = 'Tentando reconectar…';
    });
    client.on('offline', () => {
      if (client !== state.client) return;
      clearStatusTimer();
      setBrokerConnected(false);
      setDevice(null);
      clearDeviceReadings('Conexão com o broker interrompida.');
      log('Cliente MQTT offline', 'Conexão com o broker interrompida.');
    });
    client.on('close', () => {
      if (client !== state.client) return;
      clearStatusTimer();
      setBrokerConnected(false);
      setDevice(null);
      clearDeviceReadings('Conexão com o broker encerrada.');
    });
    client.on('error', error => {
      if (client !== state.client) return;
      toast(`Erro MQTT: ${error.message}`, true);
      log('Erro MQTT', error.message);
    });
  }

  function disconnect() {
    clearStatusTimer();
    const client = state.client;
    state.client = null;
    if (client) client.end(true);
    setBrokerConnected(false);
    setDevice(null);
    clearDeviceReadings('Sessão MQTT encerrada pelo usuário.');
    log('Desconectado manualmente', 'Sessão MQTT encerrada pelo usuário.');
    toast('Conexão encerrada.');
  }

  function changeDeviceIdentity() {
    // O campo é desabilitado durante a conexão; esta rotina também cobre alterações programáticas.
    clearStatusTimer();
    buildTopics();
    setDevice(null);
    clearDeviceReadings('A identificação do dispositivo foi alterada.');
    if (state.brokerConnected && state.client) {
      const oldSubscriptions = state.subscribedTopics.slice();
      state.subscribedTopics = [];
      state.client.unsubscribe(oldSubscriptions, () => {
        if (state.client && state.brokerConnected) subscribeToDeviceTopics(state.client);
      });
    }
  }

  function publish(topic, message) {
    if (!isDeviceOnline() || !state.client) {
      toast('Comando bloqueado: o ESP32 ainda não foi confirmado ONLINE.', true);
      return;
    }
    state.client.publish(topic, String(message), { qos: 0, retain: false }, error => {
      if (error) {
        toast(`Falha ao publicar: ${error.message}`, true);
        return;
      }
      log('Comando publicado', `${topic} · ${message}`);
      toast(`Comando enviado: ${message}. Aguardando estado confirmado pelo ESP32.`);
    });
  }

  function showPage(page) {
    if (!pages[page]) return;
    document.querySelectorAll('.page').forEach(element => element.classList.remove('active'));
    $(`page-${page}`).classList.add('active');
    document.querySelectorAll('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.page === page));
    $('page-title').textContent = pages[page];
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function demoMode() {
    if (state.brokerConnected) {
      toast('Desconecte do broker antes de abrir a demonstração.', true);
      return;
    }
    state.demo = true;
    toast('Demonstração visual: estes estados não vêm do ESP32 nem do MQTT.');
    setSensor(1);
    setLamp('LIGADO');
    setMode('AUTOMATICO');
    setDevice('ONLINE');
    setTimeout(() => {
      if (!state.brokerConnected && state.demo) {
        setSensor(0);
        setLamp('DESLIGADO');
      }
    }, 2500);
  }

  document.querySelectorAll('.nav-item').forEach(button => button.addEventListener('click', () => showPage(button.dataset.page)));
  document.querySelectorAll('[data-goto]').forEach(button => button.addEventListener('click', () => showPage(button.dataset.goto)));
  $('open-config').addEventListener('click', () => showPage('config'));
  $('mqtt-form').addEventListener('submit', event => { event.preventDefault(); connect(); });
  $('disconnect-button').addEventListener('click', disconnect);
  $('device-id').addEventListener('change', changeDeviceIdentity);

  ['btn-on', 'btn-on-page'].forEach(id => $(id).addEventListener('click', () => publish(topics.lampCommand, 'LIGAR')));
  ['btn-off', 'btn-off-page'].forEach(id => $(id).addEventListener('click', () => publish(topics.lampCommand, 'DESLIGAR')));
  $('btn-auto').addEventListener('click', () => publish(topics.lampCommand, 'AUTO'));
  $('mode-auto').addEventListener('click', () => publish(topics.lampCommand, 'AUTO'));

  function syncTimer(value) {
    const seconds = Math.max(1, Math.min(3600, Number(value) || 1));
    $('timer-range').value = seconds;
    $('timer-input').value = seconds;
    $('timer-value').textContent = seconds;
  }
  $('timer-range').addEventListener('input', event => syncTimer(event.target.value));
  $('timer-input').addEventListener('input', event => syncTimer(event.target.value));
  $('save-timer').addEventListener('click', () => publish(topics.time, String(Number($('timer-input').value))));
  $('clear-history').addEventListener('click', () => { state.events = []; renderEvents(); toast('Histórico desta sessão limpo.'); });

  $('timer-range').disabled = true;
  $('timer-input').disabled = true;
  buildTopics();
  setBrokerConnected(false);
  setDevice(null);
  setSensor(null);
  setLamp(null);
  setMode(null);
  renderEvents();
})();
