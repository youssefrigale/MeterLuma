import { AppSelect } from './AppSelect';
import { useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { usePanelShortcut } from './usePanelShortcut';
import { m, nativeText } from './i18n';

export function PanelShortcutSettings({ shortcut }: { shortcut: ReturnType<typeof usePanelShortcut> }) {
  const [modifier, setModifier] = useState(shortcut.active?.split('+')[1] ?? 'Shift');
  const [letter, setLetter] = useState(shortcut.active?.split('+')[2] ?? 'M');
  const candidate = `CommandOrControl+${modifier}+${letter}`;
  const text = m.settings.shortcut;
  return <section><h2>{text.heading}</h2><p>{text.description}</p>
    <form className="feature-form panel-shortcut-form" onSubmit={event => { event.preventDefault(); void shortcut.apply(candidate); }}>
      <label>{text.modifiers}<AppSelect aria-label={text.modifiersLabel} value={modifier} onValueChange={value => setModifier(value)}><option value="Shift">Command / Ctrl + Shift</option><option value="Alt">Command / Ctrl + Alt</option></AppSelect></label>
      <label>{text.letter}<input aria-label={text.letterLabel} value={letter} maxLength={1} onChange={event => setLetter(event.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}/></label>
      <button className="button" disabled={!isTauri() || shortcut.busy || !/^[A-Z]$/.test(letter) || candidate === shortcut.active}>{text.apply}</button>
      {shortcut.active && <button className="button" type="button" disabled={shortcut.busy} onClick={() => void shortcut.apply(null)}>{text.remove}</button>}
    </form><p role="status">{nativeText(shortcut.error) || (shortcut.active ? text.active(shortcut.active.replace('CommandOrControl', 'Command / Ctrl')) : text.none)}</p>
  </section>;
}
