import type { MatchState, Player } from '../../sim/types';
import { positionGroupOf, type PersistentPlayer } from '../../data/players';

export interface LiveSubstitutionProposal {
  team: 0 | 1;
  outPitchId: number;
  inCareerPlayer: PersistentPlayer;
  reason: string;
}

export function evaluateMatchSubstitution(
  state: MatchState,
  team: 0 | 1,
  bench: readonly PersistentPlayer[],
  usedSubs: number
): LiveSubstitutionProposal | null {
  if (usedSubs >= 5 || bench.length === 0) return null;
  const minute = state.matchTime / 60;
  if (minute < 56 || state.setPiece || state.finished) return null;

  const onPitch = state.players.filter((p) => p.team === team && !p.keeper);
  const tired = [...onPitch]
    .filter((p) => p.stamina < 0.72 || minute >= 74)
    .sort((a, b) => a.stamina - b.stamina);

  if (tired.length === 0) return null;
  const outPlayer: Player = tired[0];

  const desiredGroup =
    outPlayer.line === 1 ? 'DEF' : outPlayer.line === 2 ? 'MID' : 'FWD';

  const candidates = bench
    .filter((b) => positionGroupOf(b.primaryPosition) !== 'GK')
    .sort((a, b) => {
      const aMatch = positionGroupOf(a.primaryPosition) === desiredGroup ? 8 : 0;
      const bMatch = positionGroupOf(b.primaryPosition) === desiredGroup ? 8 : 0;
      return b.overall + bMatch - (a.overall + aMatch);
    });

  if (candidates.length === 0) return null;
  return {
    team,
    outPitchId: outPlayer.id,
    inCareerPlayer: candidates[0],
    reason: outPlayer.stamina < 0.72 ? 'Refrescar piernas por desgaste' : 'Ajuste táctico desde el banquillo',
  };
}
