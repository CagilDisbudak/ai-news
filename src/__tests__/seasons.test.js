import { describe, expect, it } from 'vitest';
import { seasonLabel, seasonOptions, stageLabel } from '../services/sportsService';
import { groupSeasonEvents, teamRecord } from '../utils/seasonMatches';

const ev = (id, date, home, away, hs, as, extra = {}) => ({
  id,
  date: Date.parse(date),
  state: hs == null ? 'pre' : 'post',
  home: { id: home, name: `T${home}`, score: hs },
  away: { id: away, name: `T${away}`, score: as },
  ...extra,
});

describe('sezon seçenekleri', () => {
  it('bu sezondan 2018-19 sezonuna kadar yeniden eskiye listeler', () => {
    const opts = seasonOptions('tur.1', new Date(2026, 11, 7));
    expect(opts[0]).toEqual({ year: 2026, label: '2026-27' });
    expect(opts.at(-1)).toEqual({ year: 2018, label: '2018-19' });
    expect(opts).toHaveLength(9);
  });
  it('sezon başlamadan önce (Haziran) bir önceki sezon "bu sezon" sayılır', () => {
    expect(seasonOptions('tur.1', new Date(2026, 5, 10))[0].year).toBe(2025);
  });
  it('yüzyıl dönümünde etiket iki haneli kalır', () => {
    expect(seasonLabel(2099)).toBe('2099-00');
  });
});

describe('kupa turu adları', () => {
  it('bilinen turları Türkçeleştirir, bilinmeyenleri okunur yapar', () => {
    expect(stageLabel('round-of-16')).toBe('Son 16');
    expect(stageLabel('league-phase')).toBe('Lig aşaması');
    expect(stageLabel('qualifying-round-2')).toBe('Qualifying round 2');
    expect(stageLabel(null)).toBe('');
  });
});

describe('groupSeasonEvents', () => {
  const events = [
    ev('1', '2024-08-10T18:00Z', 1, 2, 2, 1, { stage: 'league-phase' }),
    ev('2', '2024-08-24T18:00Z', 3, 4, 0, 0, { stage: 'league-phase' }),
    ev('3', '2024-09-14T18:00Z', 2, 3, 1, 3, { stage: 'league-phase' }),
    ev('4', '2025-03-05T20:00Z', 1, 3, 2, 2, { stage: 'round-of-16' }),
  ];
  it('ligde aylara böler, kronolojik sırayla', () => {
    const groups = groupSeasonEvents(events, false);
    expect(groups.map((g) => g.key)).toEqual(['2024-08', '2024-09', '2025-03']);
    expect(groups[0].events.map((e) => e.id)).toEqual(['1', '2']);
    expect(groups[0].label).toMatch(/Ağustos 2024/);
  });
  it('kupada turlara böler', () => {
    const groups = groupSeasonEvents(events, true);
    expect(groups.map((g) => g.label)).toEqual(['Lig aşaması', 'Son 16']);
    expect(groups[0].events).toHaveLength(3);
  });
});

describe('teamRecord', () => {
  it('iç saha ve deplasmanı doğru sayar, oynanmamış maçları atlar', () => {
    const events = [
      ev('1', '2024-08-10T18:00Z', 1, 2, 2, 1), // 1 kazandı
      ev('2', '2024-08-17T18:00Z', 3, 1, 3, 0), // 1 kaybetti (deplasman)
      ev('3', '2024-08-24T18:00Z', 1, 4, 1, 1), // beraberlik
      ev('4', '2024-08-31T18:00Z', 2, 3, 0, 2), // 1 oynamadı
      ev('5', '2024-09-07T18:00Z', 1, 3, null, null), // henüz oynanmadı
    ];
    expect(teamRecord(events, 1)).toEqual({ played: 3, won: 1, drawn: 1, lost: 1, gf: 3, ga: 5 });
  });
});
