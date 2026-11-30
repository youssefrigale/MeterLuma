import React from 'react';
import ReactDOM from 'react-dom/client';
import QuickView from './QuickView';
import { ErrorBoundary } from './ErrorBoundary';
import './styles.css';
import { applyLanguage } from './i18n';
import { readSettings } from './model';
import { isTauri } from '@tauri-apps/api/core';

// Windows supplies the native frame and corner clipping around this WebView.
if (isTauri() && navigator.userAgent.includes('Windows')) document.documentElement.classList.add('native-windows');
if (isTauri() && navigator.userAgent.includes('Macintosh')) document.documentElement.classList.add('native-macos');

// Resolve the saved preference before the first render.
const { theme: initialTheme, language } = readSettings();
document.documentElement.dataset.theme = initialTheme === 'system'
  ? window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  : initialTheme;

// Start provider requests immediately, including on a cold launch with the panel hidden.
// While a translated catalog loads, measure the normal panel without flashing English.
if (!applyLanguage(language)) document.documentElement.classList.add('loading-initial-language');
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><ErrorBoundary><QuickView/></ErrorBoundary></React.StrictMode>,
);
