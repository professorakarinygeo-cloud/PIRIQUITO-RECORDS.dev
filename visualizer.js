(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const form = $('releaseForm');
  const panel = $('pvEditor');
  const canvas = $('pvCanvas');
  if (!form || !panel || !canvas) return;
  const ctx = canvas.getContext('2d');
  const title = $('releaseTitle'), artist = $('releaseArtist'), cover = $('releaseCover'), audio = $('releaseAudio');
  const color = $('pvColor'), bg = $('pvBackground'), status = $('pvStatus'), exportButton = $('pvExport'), cancel = $('pvCancel'), download = $('pvDownload'), open = $('pvOpen');
  let coverImage = null, bgImage = null, currentCover, currentBackground, coverJob = 0, bgJob = 0, renderJob = null, resultURL = '';
  const W = canvas.width, H = canvas.height;
  function imageFromFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) { resolve(null); return; }
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível abrir a imagem.')); };
      img.src = url;
    });
  }
  function crop(img, x, y, w, h) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const sw = w / scale, sh = h / scale;
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  }
  function fitText(text, maxWidth, maxSize, weight, y) {
    let size = maxSize;
    do { ctx.font = weight + ' ' + size + 'px Arial, sans-serif'; if (ctx.measureText(text).width <= maxWidth || size <= 24) break; size -= 2; } while (true);
    if (ctx.measureText(text).width > maxWidth) {
      while (text.length > 1 && ctx.measureText(text + '…').width > maxWidth) text = text.slice(0,-1);
      text += '…';
    }
    ctx.fillText(text, W / 2, y);
  }
  function frame(values, design) {
    const d = design || { color: color.value, cover: coverImage, background: bgImage, title: title.value.trim(), artist: artist.value.trim() };
    ctx.fillStyle = d.color;
    ctx.fillRect(0,0,W,H);
    if (d.background) crop(d.background,0,0,W,H);
    const gradient = ctx.createLinearGradient(0,0,W,H);
    gradient.addColorStop(0,'rgba(0,0,0,.14)');
    gradient.addColorStop(1,'rgba(0,0,0,.55)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,W,H);
    const side = 340, x = (W-side)/2, y = 64;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.42)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 15;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x,y,side,side);
    ctx.restore();
    if (d.cover) crop(d.cover,x,y,side,side);
    else {
      ctx.fillStyle = '#193b2c'; ctx.fillRect(x,y,side,side);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '72px Arial'; ctx.fillText('♫',W/2,y+190);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    fitText(d.title || 'Nome da música', W-120, 52, 'bold', 457);
    ctx.fillStyle = 'rgba(255,255,255,.86)';
    fitText(d.artist || 'Nome do artista', W-120, 32, 'normal', 512);
    const count = 43, barW = 9, gap = 7, left = (W-count*(barW+gap)+gap)/2;
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    for (let i=0;i<count;i++) {
      const sample = values ? values[Math.floor(i * Math.min(values.length, 150) / count)] / 255 : 0;
      const h = values ? 4+84*sample : 5;
      ctx.fillRect(left+i*(barW+gap),608-h/2,barW,h);
    }
  }
  function clearResult() {
    if (resultURL) URL.revokeObjectURL(resultURL);
    resultURL = '';
    download.hidden = true;
    download.removeAttribute('href');
  }
  async function refreshImages() {
    const c = cover.files[0], b = bg.files[0];
    const tasks = [];
    if (c !== currentCover) {
      currentCover = c; coverImage = null; const id = ++coverJob;
      tasks.push(imageFromFile(c).then(img => { if (id === coverJob) coverImage = img; }));
    }
    if (b !== currentBackground) {
      currentBackground = b; bgImage = null; const id = ++bgJob;
      tasks.push(imageFromFile(b).then(img => { if (id === bgJob) bgImage = img; }));
    }
    await Promise.all(tasks);
  }
  async function preview() {
    if (panel.hidden || renderJob) return;
    try { await refreshImages(); if (!renderJob && !panel.hidden) frame(); }
    catch (err) { status.textContent = err.message; }
  }
  open.addEventListener('click', () => {
    panel.hidden = false; open.setAttribute('aria-expanded','true');
    preview(); panel.scrollIntoView({block:'nearest', behavior:'smooth'});
  });
  for (const el of [title,artist,cover,audio,color,bg]) {
    el.addEventListener(el.type === 'file' ? 'change' : 'input', () => {
      if (!renderJob) { clearResult(); status.textContent = ''; preview(); }
    });
  }
  $('pvResetBackground').addEventListener('click', () => {
    bg.value = ''; color.value = '#16834b'; clearResult(); status.textContent = ''; preview();
  });
  function stopJob(job, reason) {
    if (!job || job.reason) return;
    job.reason = reason;
    try { job.source?.stop(); } catch {}
    try { if (job.recorder && job.recorder.state !== 'inactive') job.recorder.stop(); } catch {}
  }
  cancel.addEventListener('click', () => {
    stopJob(renderJob, 'Cancelado'); status.textContent = 'Cancelando…';
  });
  form.addEventListener('reset', () => {
    stopJob(renderJob,'Cancelado');
    setTimeout(() => { clearResult(); color.value = '#16834b'; bg.value = ''; panel.hidden = true; open.setAttribute('aria-expanded','false'); status.textContent = ''; },0);
  });
  function setBusy(busy) {
    exportButton.disabled = busy;
    cancel.hidden = !busy;
    for (const el of [color,bg,$('pvResetBackground'),title,artist,cover,audio]) el.disabled = busy;
    const submit = $('releaseSubmit');
    if (submit) {
      if (busy) { submit.dataset.pvWasDisabled = String(submit.disabled); submit.disabled = true; }
      else if (submit.dataset.pvWasDisabled !== undefined) { if (submit.dataset.pvWasDisabled === 'false') submit.disabled = false; delete submit.dataset.pvWasDisabled; }
    }
  }
  exportButton.addEventListener('click', async () => {
    if (renderJob) return;
    if ($('releaseSubmit')?.disabled) { status.textContent = 'Aguarde o envio do lançamento terminar.'; return; }
    if (!title.value.trim() || !artist.value.trim() || !cover.files[0] || !audio.files[0]) {
      status.textContent = 'Preencha título, artista, capa e áudio do lançamento antes de criar o vídeo.';
      return;
    }
    if (!window.MediaRecorder || !canvas.captureStream || !(window.AudioContext || window.webkitAudioContext)) {
      status.textContent = 'Seu navegador não exporta vídeos. Tente usar uma versão recente do Chrome, Edge ou Firefox.';
      return;
    }
    clearResult();
    const job = {}; renderJob = job;
    setBusy(true); status.textContent = 'Preparando áudio e capa…';
    let timer, stream, audioContext;
    try {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      await audioContext.resume();
      // Decode only the already-selected artist upload. No network requests.
      const audioFile = audio.files[0];
      const [buffer, artwork, background] = await Promise.all([
        audioContext.decodeAudioData(await audioFile.arrayBuffer()),
        imageFromFile(cover.files[0]), imageFromFile(bg.files[0])
      ]);
      if (job.reason) throw new Error(job.reason);
      if (!buffer.duration) throw new Error('O áudio selecionado está vazio.');
      const design = { color:color.value, cover:artwork, background, title:title.value.trim(), artist:artist.value.trim() };
      const destination = audioContext.createMediaStreamDestination();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024; analyser.smoothingTimeConstant = .72;
      const source = audioContext.createBufferSource();
      job.source = source; source.buffer = buffer; source.connect(analyser); analyser.connect(destination);
      const values = new Uint8Array(analyser.frequencyBinCount);
      frame(values,design);
      stream = canvas.captureStream(30);
      destination.stream.getAudioTracks().forEach(track => stream.addTrack(track));
      const mime = ['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, { ...(mime ? {mimeType:mime} : {}), videoBitsPerSecond:3000000, audioBitsPerSecond:128000 });
      job.recorder = recorder;
      const chunks = [];
      const finished = new Promise((resolve,reject) => {
        recorder.ondataavailable = e => { if(e.data.size) chunks.push(e.data); };
        recorder.onstop = () => resolve(new Blob(chunks,{type:recorder.mimeType || mime || 'video/webm'}));
        recorder.onerror = () => reject(new Error('O navegador não conseguiu gravar o vídeo.'));
      });
      source.onended = () => { if (recorder.state !== 'inactive') recorder.stop(); };
      recorder.start(1000);
      const startTime = audioContext.currentTime;
      source.start();
      timer = setInterval(() => {
        analyser.getByteFrequencyData(values); frame(values,design);
        const percent = Math.min(99,Math.floor(100*(audioContext.currentTime-startTime)/buffer.duration));
        status.textContent = 'Criando vídeo: '+percent+'%. Mantenha esta página aberta.';
      }, 33);
      const blob = await finished;
      if (job.reason) throw new Error(job.reason);
      if (!blob.size) throw new Error('O vídeo ficou vazio. Tente outro navegador.');
      resultURL = URL.createObjectURL(blob);
      download.href = resultURL;
      download.download = (design.artist+' - '+design.title).replace(/[^\p{L}\p{N} ._-]/gu,'_').slice(0,150) + '-visualizer.' + (blob.type.includes('mp4')?'mp4':'webm');
      download.hidden = false;
      status.textContent = 'Visualizer pronto! Baixe o vídeo com o áudio completo antes de enviar seu lançamento.';
    } catch (err) {
      status.textContent = job.reason ? 'Criação cancelada.' : 'Não foi possível criar o vídeo: ' + (err.message || 'tente novamente.');
    } finally {
      clearInterval(timer);
      try { job.source?.stop(); } catch {}
      stream?.getTracks().forEach(track => track.stop());
      if (audioContext && audioContext.state !== 'closed') await audioContext.close().catch(()=>{});
      renderJob = null; setBusy(false); preview();
    }
  });
  window.addEventListener('pagehide', () => { stopJob(renderJob,'Cancelado'); clearResult(); });
})();