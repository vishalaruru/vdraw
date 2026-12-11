import React, { useState, useEffect } from 'react';

interface AccIframeWrapperProps {
  standaloneUrl?: string;
}

export const AccIframeWrapper: React.FC<AccIframeWrapperProps> = ({
  standaloneUrl = 'https://datk.acc.dazn-stage.com',
}) => {
  const [isLoaded, setIsLoaded] = useState(false);

  // Auto-collapse ACC Portal side navigation on mount
  useEffect(() => {
    const toggleNav = () => {
      try {
        localStorage.setItem('navPinned', 'false');
        localStorage.setItem('sidebar_collapsed', 'true');
        localStorage.setItem('acc_nav_expanded', 'false');

        const accNav = document.getElementById('acc-nav') || document.querySelector('[id*="acc-nav"]');
        if (!accNav) return;

        const isExpanded = accNav.getAttribute('aria-expanded') === 'true' || accNav.clientWidth > 120;
        if (isExpanded) {
          const buttons = Array.from(accNav.querySelectorAll('button'));
          const topButtons = buttons.filter((b) => b.getBoundingClientRect().top < 150);
          const toggleBtn =
            topButtons.find((btn) => {
              const label = (
                btn.getAttribute('aria-label') ||
                btn.getAttribute('title') ||
                btn.className ||
                ''
              ).toLowerCase();
              return (
                label.includes('toggle') ||
                label.includes('collapse') ||
                label.includes('minimize') ||
                label.includes('sidebar') ||
                label.includes('navigation') ||
                label.includes('menu')
              );
            }) ||
            topButtons[topButtons.length - 1] ||
            buttons[0];

          if (toggleBtn) {
            toggleBtn.click();
          }
        }
      } catch (err) {
        console.warn('Failed to auto-collapse acc-nav:', err);
      }
    };

    const t1 = setTimeout(toggleNav, 150);
    const t2 = setTimeout(toggleNav, 600);
    const t3 = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 1200);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100vh',
        maxHeight: '100vh',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#fbfbfb',
      }}
    >
      {!isLoaded && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#fbfbfb',
            zIndex: 10,
          }}
        >
          <div
            style={{
              width: '40px',
              height: '40px',
              border: '3px solid #e2e8f0',
              borderTopColor: '#000000',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
            }}
          />
          <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
          <p
            style={{
              marginTop: '14px',
              fontSize: '13px',
              fontWeight: 600,
              color: '#334155',
              fontFamily: 'system-ui, -apple-system, sans-serif',
              letterSpacing: '-0.01em',
            }}
          >
            Loading DAZN Architect's Tool Kit...
          </p>
        </div>
      )}
      <iframe
        src={
          standaloneUrl.includes('?')
            ? `${standaloneUrl}&acc_embedded=1`
            : `${standaloneUrl}?acc_embedded=1`
        }
        title="DATK — DAZN Architect's Tool Kit"
        style={{
          width: '100%',
          height: '100%',
          border: 'none',
          display: 'block',
          flex: '1 1 0%',
        }}
        allow="clipboard-read; clipboard-write; camera; microphone"
        onLoad={() => setIsLoaded(true)}
      />
    </div>
  );
};
