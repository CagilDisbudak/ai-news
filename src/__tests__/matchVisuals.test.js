// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { formationLayout, parseFormation, positionDepth, positionLateral, shortName } from '../utils/formation';
import { colorDistance, contrast, kitColors, textOn, visibleOn } from '../utils/colors';
import { dominantSpell, eventSeconds, firstHalfEnd, minuteLabel, momentumSeries, threat, xgRace } from '../utils/momentum';
import { fixMachine, prepareForMachine, translateCommentaryLine } from '../utils/commentaryTr';
import { localizeTeams, mapPlays } from '../services/sportsService';

afterEach(() => vi.unstubAllGlobals());
const summary = JSON.parse(readFileSync(new URL('./fixtures/espn-summary.json', import.meta.url)));
const playsSample = JSON.parse(readFileSync(new URL('./fixtures/espn-plays-eng.json', import.meta.url)));

describe('diziliş yerleşimi', () => {
  const starters = summary.rosters[0].roster
    .filter((p) => p.starter)
    .map((p) => ({ name: p.athlete.displayName, position: p.position.abbreviation, formationPlace: Number(p.formationPlace) }));

  it('4-2-3-1: kaleci + 4-2-3-1 hatları, sol bek solda, forvet en önde', () => {
    const layout = formationLayout(starters, '4-2-3-1');
    expect(layout).toHaveLength(11);
    const lines = [0, 1, 2, 3, 4].map((l) => layout.filter((e) => e.line === l).length);
    expect(lines).toEqual([1, 4, 2, 3, 1]);
    const by = (name) => layout.find((e) => e.player.name === name);
    expect(by('Muhammed Sengezer').depth).toBeLessThan(0.1);
    // ESPN "LM/RM" dese de 4-2-3-1'in ikili hattına düşerler
    expect(by('Jakub Kaluzinski').line).toBe(2);
    expect(by('Olivier Kemen').line).toBe(2);
    expect(by('Davie Selke').depth).toBe(Math.max(...layout.map((e) => e.depth)));
    // Yanal: sol bek < sol stoper < sağ stoper < sağ bek
    const lat = ['Saba Kharebashvili', 'Jerome Opoku', 'Onur Bulut', 'Michal Karbownik'].map((n) => by(n).lateral);
    expect([...lat].sort((a, b) => a - b)).toEqual(lat);
    expect(by('Ivan Brnic').lateral).toBeLessThan(by('Andreas Skov Olsen').lateral);
  });

  it('diziliş eksik ya da tutarsızsa mevki derinliğine göre gruplar; üçlü savunmada bekler öne kayar', () => {
    const layout = formationLayout(starters, '');
    expect(layout).toHaveLength(11);
    expect(new Set(layout.map((e) => e.line)).size).toBeGreaterThanOrEqual(4);
    const three = [
      { name: 'K', position: 'G' },
      { name: 'S1', position: 'CD-L' },
      { name: 'S2', position: 'CD' },
      { name: 'S3', position: 'CD-R' },
      { name: 'LWB', position: 'LB' },
      { name: 'RWB', position: 'RB' },
      { name: 'M1', position: 'CM-L' },
      { name: 'M2', position: 'CM-R' },
      { name: 'F1', position: 'CF-L' },
      { name: 'F2', position: 'CF-R' },
      { name: 'F3', position: 'F' },
    ];
    const l = formationLayout(three, '3-4-3');
    expect(l.filter((e) => e.line === 1).map((e) => e.player.name)).toEqual(['S1', 'S2', 'S3']);
    expect(l.find((e) => e.player.name === 'LWB').line).toBe(2);
  });

  it('mevki ve isim yardımcıları', () => {
    expect(parseFormation('4-2-3-1')).toEqual([4, 2, 3, 1]);
    expect(positionDepth('G')).toBe(0);
    expect(positionDepth('AM-R')).toBeGreaterThan(positionDepth('DM'));
    expect(positionLateral('LB')).toBe(-2);
    expect(positionLateral('CD-R')).toBe(1);
    expect(shortName('Virgil van Dijk')).toBe('van Dijk');
    expect(shortName('Moisés Caicedo')).toBe('Caicedo');
    expect(shortName('Vinícius Júnior')).toBe('Vinícius Júnior');
    expect(shortName('Estêvão')).toBe('Estêvão');
  });
});

describe('takım renkleri', () => {
  it('forma rengi üstünde okunur yazı ve ayırt edilebilir formalar', () => {
    expect(textOn('#ffff00')).toBe('#111111');
    expect(textOn('#003399')).toBe('#ffffff');
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0);
    // İki kırmızı forma: deplasman alternatif rengine geçer
    const k = kitColors({ kit: 'd11317' }, { kit: 'ff0000', kitAlt: 'ffffff' });
    expect(k.home).toBe('#d11317');
    expect(k.away).toBe('#ffffff');
    expect(colorDistance(k.home, k.away)).toBeGreaterThan(150);
    // Hiç ayırt edici renk yoksa nötr
    expect(kitColors({ kit: 'ffffff' }, { kit: 'fefefe' }).away).toBe('#18181b');
    // Koyu temada siyah renk görünmez: alternatife düşer
    expect(visibleOn(['#000000', '#ffffff'], '#1e1e1e', '#555')).toBe('#ffffff');
  });
});

describe('momentum ve xG akışı', () => {
  const plays = mapPlays(playsSample.items);
  const half1End = firstHalfEnd(plays);

  it('dakika etiketleri ve olay saniyesi aynı ekseni kullanır', () => {
    expect(half1End).toBeGreaterThan(2700);
    expect(minuteLabel(0, half1End)).toBe("1'");
    expect(minuteLabel(2760, half1End)).toBe("45+2'");
    expect(minuteLabel(half1End + 10, half1End)).toBe("46'");
    expect(minuteLabel(half1End + 46 * 60, half1End)).toBe("90+2'");
    expect(eventSeconds("67'", half1End)).toBe(half1End + 21 * 60 + 30);
    expect(eventSeconds("45'+2'", half1End)).toBe(46 * 60 + 30);
    expect(eventSeconds('', half1End)).toBeNull();
  });

  it('tehdit puanı: kendi yarı sahası 0, ceza sahası ve şut yüksek', () => {
    expect(threat({ kind: 'pass', x: 30, y: 50 })).toBe(0);
    expect(threat({ kind: 'touch', x: 90, y: 50 })).toBeGreaterThan(threat({ kind: 'touch', x: 70, y: 50 }));
    expect(threat({ kind: 'shot', x: 90, y: 50, xg: 0.4 })).toBeGreaterThan(2);
    expect(threat({ kind: 'other', x: 99, y: 50 })).toBe(0);
  });

  it('Chelsea 3-0 maçında momentum ev sahibi lehine, xG toplamları şutlarla tutarlı', () => {
    const { bins, max } = momentumSeries(plays, '363', { bin: 120 });
    expect(bins.length).toBeGreaterThan(45);
    const net = bins.reduce((a, b) => a + b.value, 0);
    expect(net).toBeGreaterThan(0);
    expect(max).toBeGreaterThan(0);
    expect(bins.reduce((a, b) => a + b.shots.home + b.shots.away, 0)).toBe(plays.filter((p) => p.kind === 'shot').length);
    const race = xgRace(plays, '363');
    expect(race.totals.home).toBeCloseTo(2.91, 1);
    expect(race.totals.away).toBeCloseTo(0.65, 1);
    expect(race.home.at(-1).xg).toBeCloseTo(race.totals.home);
    // Basamaklar azalmaz
    expect(race.home.every((p, i) => i === 0 || p.xg >= race.home[i - 1].xg)).toBe(true);
    expect(dominantSpell(bins, 'home', 0.35, max)).not.toBeNull();
  });
});

describe('anlatım çevirisi', () => {
  it('bilinen kalıpları doğru futbol terimleriyle çevirir', () => {
    expect(translateCommentaryLine('Foul by Moisés Caicedo (Chelsea).')).toBe('Moisés Caicedo (Chelsea) faul yaptı.');
    expect(translateCommentaryLine('Dominik Szoboszlai (Liverpool) wins a free kick in the defensive half.')).toBe(
      'Dominik Szoboszlai (Liverpool) kendi yarı sahasında serbest vuruş kazandı.',
    );
    expect(
      translateCommentaryLine(
        'Goal! Chelsea 3, Liverpool 0. Estêvão (Chelsea) left footed shot from the right side of the box to the bottom right corner. Assisted by Moisés Caicedo.',
      ),
    ).toBe('GOL! Chelsea 3, Liverpool 0. Estêvão (Chelsea) ceza sahasının sağından sol ayakla vurdu, top sağ alt köşeye gitti. Asist: Moisés Caicedo.');
    expect(
      translateCommentaryLine(
        'Attempt saved. Florian Wirtz (Liverpool) left footed shot from the centre of the box is saved in the centre of the goal by Emiliano Martínez (Chelsea). Assisted by Alexander Isak.',
      ),
    ).toBe('İsabetli şut. Florian Wirtz (Liverpool) ceza sahasının ortasından sol ayakla vurdu, Emiliano Martínez (Chelsea) kalenin ortasında kurtardı. Asist: Alexander Isak.');
    expect(translateCommentaryLine('Substitution, Liverpool. Trey Nyoni replaces Alexis Mac Allister.')).toBe(
      'Oyuncu değişikliği, Liverpool. Trey Nyoni oyuna girdi, Alexis Mac Allister çıktı.',
    );
    expect(translateCommentaryLine('Second yellow card to Bradley Barcola (Liverpool) for a bad foul.')).toBe(
      'Bradley Barcola (Liverpool) ikinci sarı karttan kırmızı kart gördü (sert faul).',
    );
    expect(translateCommentaryLine("Milan Skriniar (Fenerbahçe) Own Goal at 30'")).toBe('Milan Skriniar (Fenerbahçe) kendi kalesine gol attı.');
    expect(translateCommentaryLine("Paul Onuachu (Trabzonspor) Goal at 90'+1'")).toBe('GOL! Paul Onuachu (Trabzonspor) golü attı.');
  });

  it('fixture anlatımının tamamı tanınır; tanınmayan cümle makine çevirisine bırakılır', () => {
    expect(summary.commentary.every((c) => translateCommentaryLine(localizeTeams(c.text)))).toBe(true);
    expect(translateCommentaryLine('The crowd sings a new chant.')).toBeNull();
    expect(prepareForMachine('Goal! Something unusual.')).toBe('GOL! Something unusual.');
    expect(fixMachine('Amaç! Bir şey')).toBe('GOL! Bir şey');
  });

  it('ASCII takım adlarını Türkçeleştirir', () => {
    expect(localizeTeams("Fabio Miretti (Besiktas) Goal at 88'")).toBe("Fabio Miretti (Beşiktaş) Goal at 88'");
    expect(localizeTeams('X (Istanbul Basaksehir) Yellow Card')).toBe('X (Başakşehir) Yellow Card');
    expect(localizeTeams('Arsenal (Arsenal)')).toBe('Arsenal (Arsenal)');
  });
});

describe('fetchMatchSummary: görsel ayrıntılar', () => {
  it('takım rengi, ilk yarı skoru, forma rengi, pas isabeti ve kendi kalesine gol', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(summary), { status: 200 })));
    const { fetchMatchSummary } = await import('../services/sportsService');
    const m = await fetchMatchSummary('tur.1', '401888234');
    expect(m.home.color).toBe('#ff6600');
    expect([m.home.halfTime, m.away.halfTime]).toEqual([1, 0]);
    expect(m.lineups[0].kit).toBe('#fd9854');
    expect(m.lineups[1].kitAlt).toBe('#efe47f');
    expect(m.home.stats.passAccuracy).toBeCloseTo(221 / 282, 3);
    expect(m.teamStatKeys.every(([, , , group]) => group)).toBe(true);
    const skriniar = m.lineups[1].starters.concat(m.lineups[1].bench).find((p) => p.name === 'Milan Skriniar');
    expect(skriniar.ownGoals).toBe(1);
    expect(m.videos).toEqual([]);
    expect(m.report).toBeNull();
    // Anlatımda takım adları Türkçe
    expect(m.commentary.some((c) => c.text.includes('(Başakşehir)'))).toBe(true);
  });
});
