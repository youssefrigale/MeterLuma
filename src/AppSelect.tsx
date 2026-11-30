import { Children, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  'aria-label': string;
  value: string | number | undefined;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  children: ReactNode;
}
type Option = { value?: string | number; children: ReactNode; disabled?: boolean; lang?: string };

export function AppSelect({ children, value, onValueChange, disabled = false, 'aria-label': label }: Props) {
  const options = Children.toArray(children).flatMap(child => isValidElement<Option>(child) && child.type === 'option' ? [child.props] : []);
  const [active, setActive] = useState<number | null>(null);
  const [position, setPosition] = useState<CSSProperties>({});
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef({ text: '', at: 0 });
  const id = useId();
  const open = active !== null && !disabled;
  const selected = options.findIndex(option => String(option.value) === String(value));
  const available = options.flatMap((option, index) => option.disabled ? [] : [index]);

  function choose(index: number) {
    if (!options[index] || options[index].disabled || disabled) return;
    setActive(null);
    onValueChange(String(options[index].value));
  }
  function toggle() {
    button.current?.focus({ preventScroll: true });
    setActive(open ? null : available.includes(selected) ? selected : available[0] ?? null);
  }
  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    if (key === 'Tab') { setActive(null); return; }
    if (key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setActive(null); return; }
    if (!available.length || event.ctrlKey || event.metaKey) return;
    const index = available.indexOf(active ?? selected);
    if (key === 'Enter' || key === ' ') {
      if (open) choose(active); else toggle();
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      const offset = key === 'ArrowDown' ? 1 : -1;
      setActive(available[Math.max(0, Math.min(available.length - 1, index + offset))]);
    } else if (key === 'Home' || key === 'End') {
      setActive(key === 'Home' ? available[0] : available[available.length - 1]);
    } else if (key.length === 1 && !event.altKey) {
      const now = Date.now();
      const input = key.toLocaleLowerCase();
      const prefix = (now - search.current.at < 650 ? search.current.text : '') + input;
      search.current = { text: prefix, at: now };
      const repeated = [...prefix].every(letter => letter === input);
      const from = Math.max(0, index + (repeated ? 1 : 0));
      const match = [...available.slice(from), ...available.slice(0, from)].find(i =>
        String(options[i].children).toLocaleLowerCase().startsWith(repeated ? input : prefix));
      if (match !== undefined) { if (open) setActive(match); else choose(match); }
    } else return;
    event.preventDefault();
  }

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = button.current!.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom - 8;
      const above = rect.top - 8;
      const up = below < Math.min(230, options.length * 32) && above > below;
      setPosition({ left: rect.left, width: rect.width, maxHeight: Math.max(0, Math.min(230, up ? above : below)),
        ...(up ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }) });
    };
    place();
    window.addEventListener('resize', place);
    const scroll = (event: Event) => { if (!(event.target instanceof Node && menu.current?.contains(event.target))) place(); };
    document.addEventListener('scroll', scroll, true);
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !button.current?.contains(event.target) && !menu.current?.contains(event.target)) setActive(null); };
    document.addEventListener('pointerdown', outside);
    return () => { window.removeEventListener('resize', place); document.removeEventListener('scroll', scroll, true); document.removeEventListener('pointerdown', outside); };
  }, [open, options.length]);
  useEffect(() => {
    if (open) menu.current?.children[active]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active, open]);
  useEffect(() => { if (disabled) setActive(null); }, [disabled]);

  return <>
    <button type="button" className="app-select" ref={button} role="combobox" aria-label={label} disabled={disabled}
      aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-activedescendant={open ? id + '-' + active : undefined}
      onClick={toggle} onKeyDown={keyDown} onBlur={() => setActive(null)}><span lang={options[selected]?.lang}>{options[selected]?.children}</span></button>
    {open && createPortal(<div id={id} ref={menu} role="listbox" aria-label={label} className="app-select-menu" style={position}>
      {options.map((option, index) => <div id={id + '-' + index} key={option.value} role="option" lang={option.lang}
        aria-selected={index === selected} aria-disabled={option.disabled || undefined} className={index === active ? 'is-active' : undefined}
        onMouseDown={event => event.preventDefault()} onPointerMove={() => { if (!option.disabled) setActive(index); }}
        onClick={() => choose(index)}>{option.children}</div>)}
    </div>, button.current?.closest('dialog') ?? document.body)}
  </>;
}
