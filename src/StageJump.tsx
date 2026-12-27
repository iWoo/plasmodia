// Options -> Jump to stage, and the badge a test game wears. Only on the dev server.
// A test game never touches the player's own: see game/testGame.ts.

import { useState } from 'react'
import { CONDITIONS, STAGE_NAMES, TEST_GAME, addressOf, type Condition, type StageName } from './game/testGame'
import { OptionsSection, Switch } from './kit/options'

const STAGES = Object.entries(STAGE_NAMES) as [StageName, string][]
const EXTRAS = Object.entries(CONDITIONS) as [Condition, string][]

export function StageJump({ save }: { save: () => void }) {
  const [conditions, setConditions] = useState<Condition[]>(TEST_GAME?.conditions ?? [])
  const go = (stage: StageName) => {
    // (The player's own game is saved as it's left. In a test game this only saves in memory.)
    save()
    window.location.assign(addressOf({ stage, conditions }))
  }
  return (
    <OptionsSection
      title="Jump to stage (testing only)"
      note="Opens a new test game partway through. Your own game is saved first and isn't touched: a test game is never stored, and is gone when you close or reload the page."
    >
      <div className="stage-jump">
        <div className="stage-extras">
          {EXTRAS.map(([id, name]) => (
            <Switch key={id} on={conditions.includes(id)} set={(on) => setConditions(on ? [...conditions, id] : conditions.filter((c) => c !== id))}>
              {name}
            </Switch>
          ))}
        </div>
        <div className="save-line">
          {STAGES.map(([id, name]) => (
            <button key={id} onClick={() => go(id)}>{name}</button>
          ))}
          {TEST_GAME && <button onClick={backToOwn}>Back to my game</button>}
        </div>
      </div>
    </OptionsSection>
  )
}

/** Always in sight during a test game, so it can't be taken for the player's own. */
export function TestBadge() {
  if (!TEST_GAME) return null
  const what = [STAGE_NAMES[TEST_GAME.stage], ...TEST_GAME.conditions.map((c) => CONDITIONS[c])].join(' + ')
  return (
    <button className="test-badge" onClick={backToOwn} title={`Test game: ${what}. Nothing here is stored.`}>
      Test game: {STAGE_NAMES[TEST_GAME.stage]}, not saved. <span>Back to my game</span>
    </button>
  )
}

const backToOwn = () => window.location.assign(addressOf(null))
