/**
 * ESPN (Opta) maç anlatımını kalıplarla Türkçeye çevirir.
 *
 * Anlatım cümleleri sabit şablonlardan üretilir ("Foul by X (Takım).", "Attempt
 * saved. X (Takım) right footed shot from outside the box is saved in ...").
 * Makine çevirisi bu kalıplarda futbol terimlerini bozuyor ("Goal!" → "Amaç!"),
 * bu yüzden bilinen şablonlar burada doğrudan çevrilir; tanınmayan cümle için
 * null döner ve çağıran taraf makine çevirisine başvurur.
 */

const WHO = String.raw`(.+?\([^)]*\))`;

const FOOT = {
  'left footed shot': 'sol ayakla vurdu',
  'right footed shot': 'sağ ayakla vurdu',
  header: 'kafayla vurdu',
  'with an attempt': 'vurdu',
};
const PEN_FOOT = { 'left footed shot': 'sol ayakla', 'right footed shot': 'sağ ayakla', header: 'kafayla' };

const VAR_DECISION = {
  'No Goal': 'gol iptal edildi',
  Goal: 'gol geçerli',
  'No Penalty': 'penaltı yok',
  Penalty: 'penaltı',
  'Penalty cancelled': 'penaltı iptal edildi',
  'Card upgraded': 'kart kırmızıya çevrildi',
  'Card downgraded': 'kart sarıya çevrildi',
  'Red Card': 'kırmızı kart',
  'No Red Card': 'kırmızı kart yok',
};

const FROM = {
  'the centre of the box': 'ceza sahasının ortasından',
  'the left side of the box': 'ceza sahasının solundan',
  'the right side of the box': 'ceza sahasının sağından',
  'outside the box': 'ceza sahası dışından',
  'very close range': 'çok yakın mesafeden',
  'the left side of the six yard box': 'altıpasın solundan',
  'the right side of the six yard box': 'altıpasın sağından',
  'the centre of the six yard box': 'altıpasın içinden',
  'a difficult angle on the left': 'soldan dar açıdan',
  'a difficult angle on the right': 'sağdan dar açıdan',
  'a difficult angle and long range on the left': 'soldan uzak mesafe ve dar açıdan',
  'a difficult angle and long range on the right': 'sağdan uzak mesafe ve dar açıdan',
  'long range on the left': 'soldan uzak mesafeden',
  'long range on the right': 'sağdan uzak mesafeden',
  'more than 35 yards': '35 yardın üzerinden',
  'more than 40 yards': '40 yardın üzerinden',
  'the left wing': 'sol kanattan',
  'the right wing': 'sağ kanattan',
};

// [yönelme hâli, bulunma hâli]
const SPOT = {
  'bottom right corner': ['sağ alt köşeye', 'sağ alt köşede'],
  'bottom left corner': ['sol alt köşeye', 'sol alt köşede'],
  'top right corner': ['sağ üst köşeye', 'sağ üst köşede'],
  'top left corner': ['sol üst köşeye', 'sol üst köşede'],
  'centre of the goal': ['kalenin ortasına', 'kalenin ortasında'],
  'high centre of the goal': ['kalenin üst ortasına', 'kalenin üst ortasında'],
  'top centre of the goal': ['kalenin üst ortasına', 'kalenin üst ortasında'],
};

const SIDE = { left: 'soldan', right: 'sağdan' };

const TAIL = {
  'following a corner': 'korner sonrası',
  'following a fast break': 'hızlı hücum',
  'following a set piece situation': 'duran top sonrası',
  'from a direct free kick': 'direkt serbest vuruş',
  'with a cross': 'orta',
  'with a through ball': 'ara pası',
  'with a headed pass': 'kafa pası',
};

const FREE_KICK_AT = {
  'in the defensive half': 'kendi yarı sahasında',
  'in the attacking half': 'rakip yarı sahada',
  'on the left wing': 'sol kanatta',
  'on the right wing': 'sağ kanatta',
};

const CARD_REASON = {
  'a bad foul': 'sert faul',
  'hand ball': 'elle oynama',
  'dangerous play': 'tehlikeli oyun',
  'a professional foul': 'taktik faul',
  'violent conduct': 'şiddet içeren hareket',
  'excessive celebration': 'aşırı sevinç gösterisi',
  'time wasting': 'zaman geçirme',
  'unsporting behaviour': 'sportmenlik dışı davranış',
  'dissent': 'itiraz',
  'simulation': 'simülasyon',
};

const PREFIX = {
  'Goal!': 'GOL!',
  'Attempt missed.': 'İsabetsiz şut.',
  'Attempt saved.': 'İsabetli şut.',
  'Attempt blocked.': 'Engellenen şut.',
};

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const alt = (obj) =>
  Object.keys(obj)
    .sort((a, b) => b.length - a.length)
    .map(esc)
    .join('|');

/** "following a corner with a cross" gibi ek nitelikleri sırayla çözer */
function tails(text) {
  const out = [];
  let rest = text.trim();
  const re = new RegExp(`^(${alt(TAIL)})\\s*`);
  while (rest) {
    const m = rest.match(re);
    if (!m) return null;
    out.push(TAIL[m[1]]);
    rest = rest.slice(m[0].length);
  }
  return out;
}

function shotResult(res) {
  let m;
  if ((m = res.match(new RegExp(`^to the (${alt(SPOT)})$`)))) return `top ${SPOT[m[1]][0]} gitti`;
  if ((m = res.match(new RegExp(`^is saved in the (${alt(SPOT)}) by ${WHO}$`)))) return `${m[2]} ${SPOT[m[1]][1]} kurtardı`;
  if ((m = res.match(/^misses to the (left|right)$/))) return `top ${SIDE[m[1]]} dışarı gitti`;
  if ((m = res.match(/^is close, but misses to the (left|right)$/))) return `top az farkla ${SIDE[m[1]]} dışarı gitti`;
  if ((m = res.match(/^is close, but misses the top (left|right) corner$/))) return `top az farkla ${m[1] === 'left' ? 'sol' : 'sağ'} üst köşeden dışarı gitti`;
  if (res === 'is too high') return 'top üstten auta gitti';
  if (res === 'is just a bit too high') return 'top az farkla üstten auta gitti';
  if ((m = res.match(/^is high and wide to the (left|right)$/))) return `top ${SIDE[m[1]]} ve üstten auta gitti`;
  if (res === 'is blocked') return 'şut engellendi';
  return null;
}

const RESULT_HEAD = String.raw`(to the .+?|is saved in the .+? by .+?\([^)]*\)|misses to the (?:left|right)|is close, but misses .+?(?:corner|left|right)|is too high|is just a bit too high|is high and wide to the (?:left|right)|is blocked)`;

function assist(text) {
  if (!text) return '';
  const m = text.match(/^Assisted by (.+?)((?: (?:with|following|from) .+?)*)\.$/);
  if (!m) return null;
  // Asist yapan adının içindeki "with/following" ayrımı: nitelikleri sondan çöz
  const t = m[2] ? tails(m[2]) : [];
  if (t === null) return null;
  return ` Asist: ${m[1]}${t.length ? ` (${t.join(', ')})` : ''}.`;
}

function shot(raw) {
  // "…following a corner.Goal confirmed following VAR Review." → sona not olarak ekle
  const varOk = /\.?\s*Goal confirmed following VAR Review\.?$/;
  const confirmed = varOk.test(raw);
  const text = confirmed ? `${raw.replace(varOk, '')}.` : raw;
  const note = confirmed ? ' VAR incelemesi sonrası gol onaylandı.' : '';
  const pen = text.match(new RegExp(`^(Goal! [^.]+?\\d+, [^.]+?\\d+\\.) ${WHO} converts the penalty with a (${alt(PEN_FOOT)}) to the (${alt(SPOT)})\\.$`));
  if (pen) return `${pen[1].replace('Goal!', 'GOL!')} ${pen[2]} penaltıyı ${PEN_FOOT[pen[3]]} ${SPOT[pen[4]][0]} gönderdi.${note}`;
  const head = text.match(/^(Goal!(?: [^.]+?\d+, [^.]+?\d+\.)?|Attempt missed\.|Attempt saved\.|Attempt blocked\.) (.*)$/);
  if (!head) return null;
  const prefix = head[1].startsWith('Goal!') ? head[1].replace('Goal!', 'GOL!') : PREFIX[head[1]];
  const re = new RegExp(`^${WHO} (${alt(FOOT)}) from (${alt(FROM)}) ${RESULT_HEAD}((?: (?:following|from) .+?)*)\\.(?: (Assisted by .+))?$`);
  const m = head[2].match(re);
  if (!m) return null;
  const [, who, foot, from, res, tail, ast] = m;
  const result = shotResult(res);
  const t = tail ? tails(tail) : [];
  const a = assist(ast);
  if (!result || t === null || a === null) return null;
  return `${prefix} ${who} ${FROM[from]} ${FOOT[foot]}, ${result}${t.length ? ` (${t.join(', ')})` : ''}.${a}${note}`;
}

// Süper Lig gibi ayrıntılı anlatım yayınlanmayan liglerde: "X (Takım) Goal at 10'"
const SHORT_EVENT = {
  Goal: (who) => `GOL! ${who} golü attı.`,
  'Own Goal': (who) => `${who} kendi kalesine gol attı.`,
  'Penalty - Scored': (who) => `GOL! ${who} penaltıyı gole çevirdi.`,
  'Penalty - Missed': (who) => `${who} penaltıyı kaçırdı.`,
  'Penalty - Saved': (who) => `${who} penaltıyı kurtardı.`,
  'Yellow Card': (who) => `${who} sarı kart gördü.`,
  'Red Card': (who) => `${who} kırmızı kart gördü.`,
  'Second Yellow Card': (who) => `${who} ikinci sarı karttan kırmızı kart gördü.`,
  Substitution: (who) => `Oyuncu değişikliği: ${who}.`,
};

const SIMPLE = [
  [new RegExp(`^${WHO} (${alt(SHORT_EVENT)}) at \\d+'(?:\\s*\\+\\s*\\d+')?$`), (m) => SHORT_EVENT[m[2]](m[1])],
  [/^Lineups are announced and players are warming up\.$/, () => 'Kadrolar açıklandı, oyuncular ısınıyor.'],
  [/^First Half begins\.$/, () => 'İlk yarı başladı.'],
  [/^First Half ends, (.+)\.$/, (m) => `İlk yarı sona erdi: ${m[1]}.`],
  [/^Second Half begins,? (.+)\.$/, (m) => `İkinci yarı başladı: ${m[1]}.`],
  [/^Second Half ends, (.+)\.$/, (m) => `İkinci yarı sona erdi: ${m[1]}.`],
  [/^Match ends, (.+)\.$/, (m) => `Maç sona erdi: ${m[1]}.`],
  [/^Fourth official has announced (\d+) minutes? of added time\.$/, (m) => `Dördüncü hakem ${m[1]} dakika uzatma gösterdi.`],
  [/^Delay over\. They are ready to continue\.$/, () => 'Oyun yeniden başladı.'],
  [new RegExp(`^Delay in match because of an injury ${WHO}\\.$`), (m) => `${m[1]} sakatlandı, oyun durdu.`],
  [new RegExp(`^Delay in match ${WHO} because of an injury\\.$`), (m) => `${m[1]} sakatlandı, oyun durdu.`],
  [new RegExp(`^Foul by ${WHO}\\.$`), (m) => `${m[1]} faul yaptı.`],
  [new RegExp(`^Hand ?ball by ${WHO}\\.$`), (m) => `${m[1]} elle oynadı.`],
  [/^Delay in match \((.+?)\)\.$/, (m) => `Oyun durdu (${m[1]}).`],
  [new RegExp(`^VAR Decision: (${alt(VAR_DECISION)}) (.+?)\\.$`), (m) => `VAR kararı: ${VAR_DECISION[m[1]]} – ${m[2]}.`],
  [new RegExp(`^Dangerous play by ${WHO}\\.$`), (m) => `${m[1]} tehlikeli oyun yaptı.`],
  [new RegExp(`^${WHO} wins a free kick (${alt(FREE_KICK_AT)})\\.$`), (m) => `${m[1]} ${FREE_KICK_AT[m[2]]} serbest vuruş kazandı.`],
  [/^Corner, (.+?)\. Conceded by (.+?)\.$/, (m) => `Korner, ${m[1]}. Kornere gönderen: ${m[2]}.`],
  [/^Offside, (.+?)\. (.+?) tries a through ball, but (.+?) is caught offside\.$/, (m) => `Ofsayt, ${m[1]}. ${m[2]} ara pası denedi, ${m[3]} ofsayta düştü.`],
  [/^Offside, (.+?)\. (.+?) is caught offside\.$/, (m) => `Ofsayt, ${m[1]}. ${m[2]} ofsayta düştü.`],
  [
    new RegExp(`^${WHO} is shown the (yellow|red) card(?: for (${alt(CARD_REASON)}))?\\.$`),
    (m) => `${m[1]} ${m[2] === 'red' ? 'kırmızı' : 'sarı'} kart gördü${m[3] ? ` (${CARD_REASON[m[3]]})` : ''}.`,
  ],
  [
    new RegExp(`^Second yellow card to ${WHO}(?: for (${alt(CARD_REASON)}))?\\.$`),
    (m) => `${m[1]} ikinci sarı karttan kırmızı kart gördü${m[2] ? ` (${CARD_REASON[m[2]]})` : ''}.`,
  ],
  [/^Substitution, (.+?)\. (.+?) replaces (.+?)( because of an injury)?\.$/, (m) => `Oyuncu değişikliği, ${m[1]}. ${m[2]} oyuna girdi, ${m[3]} çıktı${m[4] ? ' (sakatlık)' : ''}.`],
  [new RegExp(`^${WHO} has gone down, but the referee deems it simulation\\.$`), (m) => `${m[1]} yerde kaldı ama hakem bunu simülasyon olarak değerlendirdi.`],
  [/^Own Goal by (.+?), (.+?)\. (.+)\.$/, (m) => `Kendi kalesine gol: ${m[1]} (${m[2]}). ${m[3]}.`],
  [new RegExp(`^Penalty conceded by ${WHO} after a foul in the penalty area\\.$`), (m) => `${m[1]} ceza sahasında faul yaptı, penaltı.`],
  [/^Penalty (.+?)\. (.+?) draws a foul in the penalty area\.$/, (m) => `Penaltı, ${m[1]}. ${m[2]} ceza sahasında faul kazandı.`],
  [
    new RegExp(`^${WHO} hits the (left post|right post|bar) with a (${alt(FOOT)}) from (${alt(FROM)})((?: (?:following|from) .+?)*)\\.(?: (Assisted by .+))?$`),
    (m) => {
      const t = m[5] ? tails(m[5]) : [];
      const a = assist(m[6]);
      if (t === null || a === null) return null;
      const where = { 'left post': 'sol direkten', 'right post': 'sağ direkten', bar: 'üst direkten' }[m[2]];
      return `${m[1]} ${FROM[m[4]]} ${FOOT[m[3]]}, top ${where} döndü${t.length ? ` (${t.join(', ')})` : ''}.${a}`;
    },
  ],
];

/** Tanınan anlatım cümlesinin Türkçesi; tanınmazsa null */
export function translateCommentaryLine(text = '') {
  const clean = text.trim();
  if (!clean) return '';
  for (const [re, fn] of SIMPLE) {
    const m = clean.match(re);
    if (m) {
      const out = fn(m);
      if (out) return out;
    }
  }
  return shot(clean);
}

/** Makine çevirisine gidecek cümleyi hazırlar: bozulan terimleri önceden Türkçeleştirir */
export function prepareForMachine(text = '') {
  return text.replace(/^Goal!/, 'GOL!').replace(/^VAR Decision:/, 'VAR kararı:');
}

/** Makine çevirisinin bilinen futbol hatalarını düzeltir */
export function fixMachine(text = '') {
  return text.replace(/^Amaç!/, 'GOL!').replace(/^Hedef!/, 'GOL!');
}
