import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button className="btn" onClick={install}>
        Install Android App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button className="btn" onClick={() => setShowIOSGuide(true)}>
          Install on Home Screen
        </button>
        {showIOSGuide && (
          <div className="card-overlay" style={{ zIndex: 20 }}>
            <div className="panel card-panel">
              <div className="heading card-title">Install Vee Bissa</div>
              <div className="card-body">
                {'1. Tap the Share button in Safari.\n2. Scroll down and tap Add to Home Screen.'}
              </div>
              <button className="btn primary" onClick={() => setShowIOSGuide(false)}>
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
