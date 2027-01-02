// If drawing the screen ever fails, show what went wrong instead of a black
// page, so it can be reported (and a reload tried).

import { Component, type ReactNode } from 'react';
import { t } from './lang/text';
import { endLoading } from './loading';

export class CrashScreen extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    endLoading();
    console.error('Game screen crashed:', error);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const details = `${error.message}\n${error.stack ?? ''}`;
    return (
      <div className="crash-screen">
        <h1>{t('crash.title')}</h1>
        <p>{t('crash.about')}</p>
        <textarea readOnly value={details} />
        <div>
          <button onClick={() => navigator.clipboard?.writeText(details)}>{t('crash.copy')}</button>
          <button onClick={() => location.reload()}>{t('crash.reload')}</button>
        </div>
      </div>
    );
  }
}
