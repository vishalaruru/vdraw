if (typeof window !== 'undefined') {
  (window as any).process = (window as any).process || { env: { NODE_ENV: 'production' } };
}

import React from 'react';
import ReactDOMClient from 'react-dom/client';
import { AccIframeWrapper } from './components/AccIframeWrapper';

let root: ReactDOMClient.Root | null = null;

export async function bootstrap(_props: any) {
  return Promise.resolve();
}

export async function mount(props: any) {
  // Locate mounting container in ACC Portal shell
  const domElement =
    props?.domElement ||
    document.getElementById('single-spa-application') ||
    document.getElementById('single-spa-application:/datk') ||
    document.getElementById('single-spa-application:@dazn/acc-datk') ||
    document.getElementById('root') ||
    document.body;

  if (domElement) {
    domElement.style.height = '100%';
    domElement.style.maxHeight = '100%';
    domElement.style.width = '100%';
    domElement.style.display = 'flex';
    domElement.style.flexDirection = 'column';
    domElement.style.flex = '1';
    domElement.style.minHeight = '0';
    domElement.style.overflow = 'hidden';
  }

  const standaloneUrl =
    props?.DATK_STANDALONE_URL ||
    props?.standaloneUrl ||
    'https://datk.acc.dazn-stage.com';

  root = ReactDOMClient.createRoot(domElement);
  root.render(React.createElement(AccIframeWrapper, { standaloneUrl }));
  return Promise.resolve();
}

export async function unmount(_props: any) {
  if (root) {
    root.unmount();
    root = null;
  }
  return Promise.resolve();
}

/**
 * Default export expected by ACC Portal's createImportFn:
 * const mod = await System.import(js);
 * return typeof mod.default === 'function' ? mod.default(config) : mod.default;
 */
export default function singleSpaEntry(_config?: any) {
  return {
    bootstrap,
    mount,
    unmount,
  };
}
