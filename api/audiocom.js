const api = 'https://api.audio.com'
const origin = 'https://piriquitorecords.pp.ua'
const clientId = '1885654963258400'
const callback = origin + '/audiocom.html'

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Vary', 'Origin')
  if (req.headers.origin !== origin) return res.status(403).json({message: 'Origem não autorizada.'})
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).end()

  const body = req.body || {}
  const authorization = req.headers.authorization
  const options = {redirect: 'error', signal: AbortSignal.timeout(20000)}
  let policy
  let fileSent = false

  try {
    if (body.action === 'connect') {
      if (typeof body.code !== 'string' || body.code.length > 2048 ||
          !/^[A-Za-z0-9._~-]{43,128}$/.test(body.verifier || '')) {
        return res.status(400).json({message: 'Autorização inválida.'})
      }
      const response = await fetch(api + '/auth/token', {
        ...options, method: 'POST',
        body: new URLSearchParams({grant_type: 'authorization_code', client_id: clientId,
          redirect_uri: callback, code: body.code, code_verifier: body.verifier})
      })
      if (!response.ok) return res.status(401).json({message: 'Autorização recusada. Conecte novamente.'})
      const {access_token} = await response.json()
      if (typeof access_token !== 'string') throw new Error('Resposta de autorização inválida')
      return res.json({access_token})
    }

    if (body.action !== 'upload') return res.status(400).json({message: 'Ação inválida.'})
    if (!/^Bearer [\w.\-~+/]+=*$/.test(authorization || '')) {
      return res.status(401).json({message: 'Conecte sua conta Audio.com.'})
    }
    if (typeof body.data !== 'string' || body.data.length > 4194304 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(body.data) ||
        typeof body.title !== 'string' || !body.title.trim() || body.title.length > 150 ||
        typeof body.name !== 'string' || !/\.mp3$/i.test(body.name) || body.name.length > 200) {
      return res.status(400).json({message: 'Selecione um MP3 de até 3 MiB e informe o título.'})
    }

    const bytes = Buffer.from(body.data, 'base64')
    const created = await fetch(api + '/v1/audio/create', {
      ...options, method: 'POST',
      headers: {authorization, 'Content-Type': 'application/json'},
      body: JSON.stringify({category: 'music', mime: 'audio/mpeg', size: bytes.length,
        name: body.name, title: body.title.trim(), license: 'arr', is_listed: body.listed === true})
    })
    if (!created.ok) return res.status(created.status).json({message: 'O Audio.com recusou o envio (HTTP ' + created.status + ').'})
    policy = await created.json()

    const uploaded = await fetch(new URL(policy.url), {
      ...options, method: 'PUT', headers: {'Content-Type': 'audio/mpeg'}, body: bytes
    })
    if (!uploaded.ok) throw new Error('O armazenamento recusou o arquivo')
    fileSent = true
    const confirmed = await fetch(new URL(policy.success, api), {...options, method: 'POST'})
    if (!confirmed.ok) throw new Error('O Audio.com não confirmou o arquivo')
    const audio = policy.audio || {}
    return res.json({confirmed: true, url: audio.username && audio.slug
      ? 'https://audio.com/' + encodeURIComponent(audio.username) + '/audio/' + encodeURIComponent(audio.slug)
      : null})
  } catch {
    if (!fileSent && policy?.fail) {
      await fetch(new URL(policy.fail, api), {...options, signal: AbortSignal.timeout(2000), method: 'DELETE'}).catch(() => {})
    }
    return res.status(502).json({message: fileSent
      ? 'Arquivo enviado, mas a confirmação falhou. Confira seu perfil antes de tentar novamente.'
      : 'Falha na comunicação com o Audio.com. Tente novamente.'})
  }
}
