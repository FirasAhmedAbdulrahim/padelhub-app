// Squeezes a data-channel description into about 200 characters for a QR code.
const b64 = (hex) => btoa(String.fromCharCode(...hex.split(':').map((h) => parseInt(h, 16))));
const hex = (s) => [...atob(s)].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(':');

export function pack(desc) {
  const get = (re) => (desc.sdp.match(re) || [])[1];
  const cands = [...desc.sdp.matchAll(/a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gi)]
    .map((m) => `${m[1]}/${m[2]}`).slice(0, 5);
  return ['PH1', desc.type[0], get(/a=ice-ufrag:(\S+)/), get(/a=ice-pwd:(\S+)/),
    b64(get(/a=fingerprint:sha-256 (\S+)/i)), cands.join(',')].join('|');
}

export function unpack(text) {
  const [v, type, ufrag, pwd, fp, cands] = text.trim().split('|');
  if (v !== 'PH1' || !cands) throw new Error('Not a PadelHub code');
  const offer = type === 'o';
  const lines = ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
    `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`, `a=fingerprint:sha-256 ${hex(fp)}`,
    `a=setup:${offer ? 'actpass' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144',
    ...cands.split(',').map((c, i) => {
      const [addr, port] = c.split('/');
      return `a=candidate:${i + 1} 1 udp ${2122260223 - i * 256} ${addr} ${port} typ host`;
    }), 'a=end-of-candidates'];
  return { type: offer ? 'offer' : 'answer', sdp: lines.join('\r\n') + '\r\n' };
}
