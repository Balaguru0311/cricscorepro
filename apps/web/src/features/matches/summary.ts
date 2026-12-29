import { replay } from '@cricscore/engine';
import type { SavedMatch } from '../../db/matches';
import { oversText, withTeamNames } from '../scoring/model';
import { openersEvent, toMatchSetup } from '../setup/draft';

/** The state of a saved match, rebuilt from its events like a live one. */
export const savedState = (m: SavedMatch) => replay(toMatchSetup(m.draft), [openersEvent(m.draft), ...m.events]);

export function summary(m: SavedMatch) {
  const state = savedState(m);
  const { teams, rules } = m.draft;
  return {
    title: `${teams.A} v ${teams.B}`,
    scores: state.innings.map(
      (i) => `${teams[i.side]} ${i.runs}/${i.wickets} (${oversText(i.legalBalls, rules.ballsPerOver)})`,
    ),
    result: state.result ? withTeamNames(state.result, teams) : null,
    state,
  };
}
