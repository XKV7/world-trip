import { AUG_BY_ID } from '../data/augments';
import { AUG, BAL, type ModeId } from '../data/balance';
import { BOARD, REGIONS } from '../data/board';
import { DISRUPTS, NEWS } from '../data/disrupts';
import { KEY_BY_ID } from '../data/keys';
import { KEY_NAME } from '../data/names';
import { inflation } from '../engine/calc';
import type { Ev, MoneyWhy, NoticeCode } from '../engine/types';
import { won } from './dom';

/** 증강 등급 확률을 소수 첫째 자리까지: [72.9, 27, 0, 0.1] → '72.9%' … */
export const oddsText = (odds: readonly number[]): string[] => odds.map((v) => `${Math.round(v * 10) / 10}%`);

export const LEVELS = ['땅', '별장', '빌딩', '호텔', '랜드마크'] as const;

/** 받침에 맞는 조사. josa('서울', '을/를') → '서울을' */
export function josa(word: string, pair: string): string {
  const [a, b] = pair.split('/');
  const c = word.charCodeAt(word.length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) {
    const f = (c - 0xac00) % 28;
    if (pair === '으로/로') return word + (f !== 0 && f !== 8 ? a : b);
    return word + (f ? a : b);
  }
  if (/[0-9]$/.test(word)) return word + (/[013678]$/.test(word) ? a : b);
  return word + (/[aeiouyAEIOUY]$/.test(word) ? b : a);
}

const WHY: Partial<Record<MoneyWhy, string>> = {
  salary: '월급', tax: '세금', fee: '기금 납부', fund: '복지기금', fundBonus: '모금가', keyGain: KEY_NAME, keyFine: '벌금',
  keyTax: '건물 비용', keyGift: '축하금', aid: '국제 원조', augFull: '증강이 가득 차서', emergency: '비상금', insurance: '여행자 보험', attraction: '관광 명소',
  interest: '이자', hunter: '더블 헌터', longhaul: '장거리 노선', shorthaul: '단거리 노선', revenge: '앙갚음', premium: '권리금',
  revive: '두 번째 인생', proxy: '대납', coown: '공동 명의', meal: '기내식',
  stamp: '여권 도장', stampSet: `도장 ${BAL.stampSet}개`, open: '호텔 개장', treasure: '무인도 보물', comfort: '통행료 위로금', holiday: '황금연휴',
  visit: '관광 수입', match: '같은 눈 용돈', mono: '독점 축하금', island: '무인도 별장', subscriber: '뉴스 구독', saboteur: '방해 보조금', tollgate: '톨게이트', agency: '여행사', copycat: '복제', cheer: '꼴찌 응원금',
  souvenir: '기념품 가게', worldbank: '세계 은행', greeter: '환영 인사', savings: '정기 적금', housewarming: '입주 축하금', scratch: '즉석 복권', corner: '모서리 명당', tip: '팁 문화', lucky: '행운의 숫자', comeback: '기사회생',
  even: '짝수의 행운', mileage: '마일리지 적립', research: '연구 지원금', buildgrant: '공사 지원금', parking: '공터 주차장', dividend: '운수 배당',
  collector: '카드 수집가', overtake: '추월 차선', pension: '국민 연금',
  oddluck: '홀수의 행운', stroll: '적당한 걸음', allowance: '생활 지원금', royalty: '특허료', regionrep: '지역 대표', hotelier: '호텔 체인', cottage: '민박 사업',
  rescue: '구조대', broker: '부동산 중개', association: '건설 협회',
};
export const NOTICE: Readonly<Record<NoticeCode, string>> = {
  noCash: '살 돈이 모자라 지나친다',
  maxed: '더 지을 수 없다',
  noTakeover: '호텔 이상은 인수할 수 없다',
  noCityToSell: '팔 도시가 없어 그냥 지나간다',
  noCity: '내 도시가 없어 팔 엽서도 없다',
  noBuilding: '건물이 없어 낼 돈도 없다',
  fundEmpty: '복지기금이 비어 있다',
  taxFree: '절세의 신 덕분에 내지 않는다',
  noCash0: '현금이 없어 낼 세금도 없다',
  newsNoTarget: '무너질 건물이 없다',
  augPass: '증강을 받지 않았다',
  autobuildNone: '자동 증축할 도시가 없다',
  coWait: '고를 상대 도시가 아직 없다. 생기면 고른다',
  mineImmune: '방탄 여권으로 지뢰를 지나친다',
  barricadeImmune: '방탄 여권으로 바리케이드를 통과한다',
  transit: '환승 할인으로 통행료를 내지 않는다',
  capital: '수도라서 인수할 수 없다',
  capWait: '아직 내 도시가 없다. 생기면 수도를 고른다',
  swapWait: '아직 맞바꿀 도시가 없다. 생기면 내 턴에 고른다',
  copyNone: '복제할 증강이 없어 돈으로 받는다',
  lostExtra: '우주여행을 예약해 추가 턴은 사라진다',
  transportNoTakeover: '교통은 인수할 수 없다',
  takeoverCash: '인수하기엔 현금이 모자란다',
};
/** 너무 잦아서 기록에만 남기는 안내 */
export const QUIET: ReadonlySet<NoticeCode> = new Set(['takeoverCash', 'transportNoTakeover', 'noTakeover', 'maxed']);

/** 물가 안내를 띄울 라운드. 매 라운드 오르는 뒷부분은 시작할 때 한 번만 알린다. */
export const inflationRises = (r: number, m: ModeId): boolean => (m !== 'last' || r <= BAL.lateAfter + 1) && inflation(r, m) > inflation(r - 1, m);
export const inflationText = (r: number, m: ModeId): string =>
  `통행료가 처음의 ${Math.round(inflation(r, m) * 100)}%` + (m === 'last' && r > BAL.lateAfter ? `, 이제 라운드마다 ${Math.round((BAL.lateGrow - 1) * 100)}%씩 오른다` : '');

export function logLine(ev: Ev, name: (seat: number) => string): string | null {
  const N = 'seat' in ev && ev.seat >= 0 ? name(ev.seat) : '';
  switch (ev.e) {
    case 'round':
      if (ev.round === 1) return `차례: ${ev.view.order.map(name).join(' → ')}`;
      return inflationRises(ev.round, ev.mode) ? `물가 상승: ${inflationText(ev.round, ev.mode)}` : null;
    case 'news': return `세계 뉴스: ${ev.region >= 0 ? REGIONS[ev.region] + ' ' : ''}${NEWS[ev.id].name}`;
    case 'diceDone': return `${N} 주사위 ${ev.dice.join('+')}${ev.sum !== ev.dice.reduce((a, b) => a + b, 0) ? ' 보정' : ''} = ${ev.moves ? ev.steps : ev.sum}`;
    case 'pass': return ev.exact ? `${josa(N, '이/가')} 출발에 정확히 도착` : `${josa(N, '이/가')} 출발을 지났다`;
    case 'money': {
      const w = WHY[ev.why];
      if (!w) return null;
      if (typeof ev.to === 'number') return `${name(ev.to)} +${won(ev.amount)} (${w})`;
      return typeof ev.from === 'number' ? `${name(ev.from)} -${won(ev.amount)} (${w})` : null;
    }
    case 'buy': return `${josa(N, '이/가')} ${josa(BOARD[ev.tile].name, '을/를')} ${ev.cost ? won(ev.cost) + '에 샀다' : '공짜로 얻었다'}`;
    case 'level':
      if (ev.why === 'build') return `${BOARD[ev.tile].name}에 ${josa(LEVELS[ev.to], '을/를')} 지었다`;
      if (ev.why === 'auto') return `${josa(BOARD[ev.tile].name, '이/가')} 저절로 ${josa(LEVELS[ev.to], '으로/로')} 자랐다`;
      return `${BOARD[ev.tile].name} 건물이 한 단계 무너졌다`;
    case 'monopoly': return `${N}, ${REGIONS[ev.region]} 독점!`;
    case 'toll':
      if (ev.how === 'dark') return `${BOARD[ev.tile].name} 정전, 통행료 없음`;
      if (ev.how === 'strike') return `${BOARD[ev.tile].name} 파업, 통행료 없음`;
      if (ev.how === 'ghost') return `${josa(N, '이/가')} 파산한 ${name(ev.owner)}의 ${josa(BOARD[ev.tile].name, '을/를')} 밟았다 (기사회생 ${Math.min(AUG.ghostHits, ev.view.players[ev.owner].ghostHits)}/${AUG.ghostHits})`;
      if (ev.how === 'pass') return `${josa(N, '이/가')} 면제권으로 ${won(ev.amount)}을 아꼈다`;
      if (ev.how === 'proxy') return `은행이 ${N} 대신 ${won(ev.amount)}을 냈다`;
      return `${N} → ${name(ev.owner)} 통행료 ${won(ev.amount)}`;
    case 'sell': return `${josa(N, '이/가')} ${BOARD[ev.tile].name} ${josa(ev.to < 0 && ev.from > 0 ? '전체' : LEVELS[ev.from], '을/를')} ${won(ev.gain)}에 팔았다`;
    case 'takeover': return `${josa(N, '이/가')} ${josa(BOARD[ev.tile].name, '을/를')} ${won(ev.cost)}에 인수`;
    case 'key': return `${N} ${KEY_NAME}: ${KEY_BY_ID[ev.card].title}`;
    case 'held': return ev.used ? `${josa(N, '이/가')} 보관 카드를 썼다` : `${josa(N, '이/가')} 카드를 보관한다`;
    case 'card': return `${josa(N, '이/가')} ${ev.target >= 0 ? name(ev.target) + '에게 ' : ''}${DISRUPTS[ev.card].name}${ev.tile >= 0 ? ` (${BOARD[ev.tile].name})` : ''}`;
    case 'cardGet': return `${josa(N, '이/가')} 방해 카드를 얻었다`;
    case 'mine': return `${N}, 지뢰를 밟아 ${josa(name(ev.owner), '이/가')} ${won(ev.amount)}을 챙겼다`;
    case 'barricade': return `${josa(N, '이/가')} 바리케이드에 막혔다`;
    case 'jail': return `${josa(N, '이/가')} 무인도에 갇혔다`;
    case 'free': return ev.how === 'aug' ? `${josa(N, '은/는')} 갇히지 않는다` : `${josa(N, '이/가')} 무인도에서 나왔다`;
    case 'space': return `${josa(N, '이/가')} 다음 턴에 원하는 칸으로 떠난다`;
    case 'extra': return `${N}, 한 턴 더`;
    case 'augGet': return `${N} 증강: ${AUG_BY_ID[ev.id].name}`;
    case 'co': return ev.end ? `${BOARD[ev.tile].name} 공동 명의가 끝났다` : `${josa(N, '이/가')} ${BOARD[ev.tile].name} 공동 명의`;
    case 'cap': return ev.end ? `${josa(BOARD[ev.tile].name, '은/는')} 이제 수도가 아니다` : `${josa(N, '이/가')} ${josa(BOARD[ev.tile].name, '을/를')} 수도로 정했다`;
    case 'swap': return `${josa(N, '이/가')} ${BOARD[ev.give].name}, ${name(ev.from)}의 ${josa(BOARD[ev.tile].name, '을/를')} 맞바꿨다`;
    case 'revive': return `${josa(N, '이/가')} 두 번째 인생을 시작한다`;
    case 'bankrupt': return ev.view.players[ev.seat].ghostUntil ? `${N} 파산, ${ev.view.players[ev.seat].ghostUntil}라운드까지 기사회생을 기다린다` : `${N} 파산`;
    case 'comeback': return `${josa(N, '이/가')} 땅과 건물을 모두 갖고 되살아났다`;
    case 'ghostEnd': return `${N}, 기사회생 실패. 땅이 사라졌다`;
    case 'notice': return N ? `${N}: ${NOTICE[ev.code]}` : NOTICE[ev.code];
    default: return null;
  }
}
