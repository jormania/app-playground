import { Emblem } from './Emblem'
import { Seal } from './Seal'
import { IconDifficulty } from './icons'
import { difficultyLabel, difficultyLevel } from '../lib/difficulty'
import styles from './ScenarioView.module.css'

export function ScenarioView({ law, options, difficulty, onCycleDifficulty, onAnswer }) {
  return (
    <div className={styles.view}>
      <h2 className={styles.srOnly}>Today&rsquo;s scenario</h2>
      <p className={styles.scenario}>{law.scenarioText}</p>

      <div className={styles.sealLine}><Seal className={styles.seal} /></div>

      <div className={styles.ask}>
        <h3 className={styles.prompt}>Which law is at play?</h3>
        <button
          type="button"
          className={styles.difficulty}
          aria-label={`Difficulty: ${difficultyLabel(difficulty)} (tap to change)`}
          onClick={onCycleDifficulty}
        >
          <IconDifficulty level={difficultyLevel(difficulty)} width={18} height={18} />
          {difficultyLabel(difficulty)}
        </button>
      </div>
      <ul className={styles.options}>
        {options.map((option) => (
          <li key={option.id}>
            <button type="button" className={styles.option} onClick={() => onAnswer(option.id)}>
              <Emblem id={option.id} className={styles.emblem} />
              <span>{option.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
