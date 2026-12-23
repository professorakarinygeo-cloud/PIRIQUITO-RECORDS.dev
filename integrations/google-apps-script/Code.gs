/**
 * Piriquito Records plaque request mailer.
 * Deploy as a web app: execute as the deploying account; allow anonymous access.
 * Firebase ID tokens are validated by Firebase Auth before sending.
 */
const PROJECT_ID = 'piriquito-records-9de28';
const FIREBASE_API_KEY = 'AIzaSyCwHx0K_0bFYVtZswH_5PUoAfya4724Lmg';
const DESTINATION = 'professorakarinygeo@gmail.com';
const RATE_LIMIT_SECONDS = 21600; // one email per artist every six hours

function jsonOutput(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const payload = JSON.parse(e && e.postData ? e.postData.contents : '{}');
    const idToken = String(payload.idToken || '');
    if (!idToken || idToken.length > 5000) {
      return jsonOutput({ ok: false, error: 'missing_token' });
    }

    const verification = UrlFetchApp.fetch(
      'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(FIREBASE_API_KEY),
      {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ idToken: idToken }),
        muteHttpExceptions: true
      }
    );
    if (verification.getResponseCode() !== 200) {
      return jsonOutput({ ok: false, error: 'invalid_token' });
    }

    const verified = JSON.parse(verification.getContentText());
    const identity = verified.users && verified.users[0];
    const uid = String(identity && identity.localId || '');
    if (!identity || !uid || uid !== String(payload.artistUid || '')) {
      return jsonOutput({ ok: false, error: 'unauthorized' });
    }

    const cache = CacheService.getScriptCache();
    const rateKey = 'plaque-mail-' + uid;
    if (cache.get(rateKey)) {
      return jsonOutput({ ok: false, error: 'rate_limited' });
    }

    const artistName = clean(payload.artistName, 100) || 'Artista sem nome';
    const artistEmail = clean(identity.email || payload.artistEmail, 180);
    const metal = clean(payload.metal, 80);
    const nameText = clean(payload.nameText, 80);
    const subtitle = clean(payload.subtitle, 120);
    const requestId = clean(payload.requestId, 80);
    const logoFileName = clean(payload.logoFileName, 160);

    if (!metal || !nameText || !requestId) {
      return jsonOutput({ ok: false, error: 'missing_fields' });
    }

    const body = [
      'Nova solicitação de placa personalizada — Piriquito Records',
      '',
      'Artista: ' + artistName,
      'E-mail da conta: ' + artistEmail,
      'Metal escolhido: ' + metal,
      'Texto principal: ' + nameText,
      'Texto secundário: ' + (subtitle || '(não informado)'),
      'Logo enviada: ' + (logoFileName || 'não'),
      'ID do pedido no Firestore: ' + requestId,
      'UID do artista: ' + uid,
      '',
      'O pedido e a imagem também estão salvos na coleção plaqueRequests do Firestore.'
    ].join('\n');

    const mail = {
      to: DESTINATION,
      subject: 'Pedido de placa personalizada — ' + artistName,
      body: body,
      name: 'Piriquito Records'
    };

    if (typeof payload.logoData === 'string' && payload.logoData) {
      const match = payload.logoData.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
      if (!match || payload.logoData.length > 600000) {
        return jsonOutput({ ok: false, error: 'invalid_logo' });
      }
      mail.attachments = [
        Utilities.newBlob(
          Utilities.base64Decode(match[1]),
          'image/jpeg',
          'logo-placa-' + requestId + '.jpg'
        )
      ];
    }

    MailApp.sendEmail(mail);
    cache.put(rateKey, 'sent', RATE_LIMIT_SECONDS);
    return jsonOutput({ ok: true });
  } catch (error) {
    return jsonOutput({ ok: false, error: 'send_failed' });
  }
}

function clean(value, maxLength) {
  return String(value || '').replace(/[\r\n\t]/g, ' ').trim().slice(0, maxLength);
}
