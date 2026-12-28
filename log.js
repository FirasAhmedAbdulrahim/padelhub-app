// Pure match-log sync: one host orders points, everyone keeps a full copy.
export class MatchLog {
  constructor(me, saved) {
    this.me = me;
    this.match = null;
    this.term = 0;
    this.host = null;
    this.log = [];
    this.pending = [];
    this.n = 0;
    this.peers = new Set();
    this.onEvent = () => {};
    this.onChange = () => {};
    if (saved) Object.assign(this, saved);
  }
  get isHost() { return this.host === this.me; }
  get score() {
    const s = { A: 0, B: 0 };
    for (const e of this.log) s[e.team]++;
    return s;
  }
  save() {
    const { match, term, host, log, pending, n } = this;
    return { match, term, host, log, pending, n };
  }
  start(match) {
    Object.assign(this, { match, term: 1, host: this.me, log: [], pending: [] });
    this.onChange();
  }
  point(team) {
    const ev = { id: `${this.me}-${++this.n}`, team };
    if (this.isHost) this.commit(ev);
    else {
      this.pending.push(ev);
      this.send({ t: 'act', match: this.match, ev });
    }
    this.onChange();
    return ev.id;
  }
  commit(ev) {
    if (!this.log.some((e) => e.id === ev.id)) {
      this.log.push(ev);
      this.onEvent(ev);
    }
    const seq = this.log.findIndex((e) => e.id === ev.id);
    this.send({ t: 'ev', ...this.epoch(), seq, ev });
  }
  epoch() { return { match: this.match, term: this.term, host: this.host }; }
  hello() { return { t: 'hello', ...this.epoch(), log: this.log }; }
  beat() { this.send({ t: 'hb', ...this.epoch(), len: this.log.length }); }
  takeOver() {
    this.term++;
    this.host = this.me;
    const mine = this.pending;
    this.pending = [];
    for (const ev of mine) this.commit(ev);
    this.send(this.hello());
    this.onChange();
  }
  send(m) { for (const p of this.peers) p(m); }
  // <0: theirs is newer, >0: mine is newer
  compare(m) {
    if (this.term !== m.term) return this.term - m.term;
    if (this.host === m.host) return 0;
    return this.host > m.host ? 1 : -1;
  }
  adopt(m) {
    const has = new Set(m.log.map((e) => e.id));
    const own = m.match === this.match ? [...this.log, ...this.pending] : [];
    const old = new Set(this.log.map((e) => e.id));
    const seen = new Set();
    this.pending = own.filter((e) => !has.has(e.id) && !seen.has(e.id) && seen.add(e.id));
    Object.assign(this, { match: m.match, term: m.term, host: m.host, log: [...m.log] });
    for (const e of m.log) if (!old.has(e.id)) this.onEvent(e);
  }
  receive(m, reply) {
    if (m.t === 'act') {
      if (this.isHost && m.match === this.match) this.commit(m.ev);
    } else if (m.t === 'hello') {
      if (!m.match) reply(this.hello());
      else {
        const c = this.match === null ? -1 : this.match === m.match ? this.compare(m) : this.isHost ? 1 : -1;
        if (c < 0 || (c === 0 && !this.isHost && m.log.length >= this.log.length)) {
          this.adopt(m);
          for (const ev of this.pending) reply({ t: 'act', match: this.match, ev });
        } else if (c > 0 || this.isHost) reply(this.hello());
      }
    } else if (m.t === 'hb') {
      const c = m.match === this.match ? this.compare(m) : 0;
      if (m.match !== this.match || c < 0) reply({ t: 'need' });
      else if (c > 0) reply(this.hello());
      else if (!this.isHost && (m.len > this.log.length || this.pending.length)) reply({ t: 'need' });
    } else if (m.t === 'need') reply(this.hello());
    else if (m.t === 'ev') {
      if (m.match !== this.match || this.compare(m) !== 0) reply({ t: 'need' });
      else if (m.seq === this.log.length) {
        this.log.push(m.ev);
        this.pending = this.pending.filter((e) => e.id !== m.ev.id);
        this.onEvent(m.ev);
      } else if (m.seq > this.log.length) reply({ t: 'need' });
    }
    this.onChange();
  }
}
