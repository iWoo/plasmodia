// (First of all: older saves and settings move to the game's name before anything reads them.)
import './game/oldName.ts'
import { createRoot } from 'react-dom/client'
// (In this order: the game's own styles last, so they win.)
import './kit/kit.css'
import './devtools/look.css'
import './index.css'
import App from './App.tsx'
import { CrashScreen } from './CrashScreen.tsx'
import { loadLanguage } from './lang/text.ts'
import { showLoadingWords } from './loading.ts'

// (The words first, so nothing shows in the wrong language.)
void loadLanguage().then(() => {
  showLoadingWords()
  createRoot(document.getElementById('root')!).render(
    <CrashScreen>
      <App />
    </CrashScreen>,
  )
})
