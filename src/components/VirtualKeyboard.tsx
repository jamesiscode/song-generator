import React, { useState } from 'react';
import { Delete, CornerDownLeft, ChevronDown, ChevronUp, Keyboard as KeyboardIcon } from 'lucide-react';

interface VirtualKeyboardProps {
  activeInput: HTMLInputElement | HTMLTextAreaElement | null;
  activeFieldLabel: string;
  onEnterInInput?: () => void;
  visible: boolean;
}

const NUMBER_ROW = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const TOP_LETTERS = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
const MID_LETTERS = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'];
const BOT_LETTERS = ['z', 'x', 'c', 'v', 'b', 'n', 'm'];

function applyValueToReactInput(el: HTMLInputElement | HTMLTextAreaElement, nextValue: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (nativeSetter) {
    nativeSetter.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export const VirtualKeyboard: React.FC<VirtualKeyboardProps> = ({
  activeInput,
  activeFieldLabel,
  onEnterInInput,
  visible,
}) => {
  const [isShifted, setIsShifted] = useState(false);
  const [collapsed, setCollapsed] = useState(true);

  if (!visible) return null;

  const handleKeyPress = (action: 'shift' | 'backspace' | 'space' | 'enter' | string) => {
    if (action === 'shift') {
      setIsShifted((prev) => !prev);
      return;
    }

    if (action === 'enter') {
      if (activeInput?.tagName === 'TEXTAREA') {
        const start = activeInput.selectionStart ?? activeInput.value.length;
        const end = activeInput.selectionEnd ?? activeInput.value.length;
        const text = activeInput.value;
        const nextValue = text.slice(0, start) + '\n' + text.slice(end);
        const nextCursor = start + 1;
        applyValueToReactInput(activeInput, nextValue);
        activeInput.focus();
        requestAnimationFrame(() => {
          try {
            activeInput.setSelectionRange(nextCursor, nextCursor);
          } catch {
            // Ignore
          }
        });
        return;
      }
      onEnterInInput?.();
      return;
    }

    if (!activeInput) return;

    const start = activeInput.selectionStart ?? activeInput.value.length;
    const end = activeInput.selectionEnd ?? activeInput.value.length;
    const text = activeInput.value;

    let nextValue = text;
    let nextCursor = start;

    if (action === 'backspace') {
      if (start !== end) {
        nextValue = text.slice(0, start) + text.slice(end);
        nextCursor = start;
      } else if (start > 0) {
        nextValue = text.slice(0, start - 1) + text.slice(end);
        nextCursor = start - 1;
      }
    } else if (action === 'space') {
      nextValue = text.slice(0, start) + ' ' + text.slice(end);
      nextCursor = start + 1;
    } else {
      nextValue = text.slice(0, start) + action + text.slice(end);
      nextCursor = start + action.length;
    }

    applyValueToReactInput(activeInput, nextValue);
    activeInput.focus();
    requestAnimationFrame(() => {
      try {
        activeInput.setSelectionRange(nextCursor, nextCursor);
      } catch {
        // Ignore if input type does not support selectionRange
      }
    });
  };

  const preventFocusLoss = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
  };

  const renderCharKey = (char: string, isLetter = false) => {
    const display = isLetter && isShifted ? char.toUpperCase() : char;
    return (
      <button
        key={char}
        type="button"
        onMouseDown={(e) => {
          preventFocusLoss(e);
          handleKeyPress(display);
        }}
        onTouchStart={(e) => {
          preventFocusLoss(e);
          handleKeyPress(display);
        }}
        className="flex-1 min-h-[44px] rounded-lg bg-white border border-slate-300 shadow-[0_2px_0_0_#cbd5e1] active:translate-y-[1px] active:shadow-none text-slate-900 font-semibold text-base select-none transition-transform hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
      >
        {display}
      </button>
    );
  };

  return (
    <section
      aria-label="On-screen keyboard"
      className="mt-4 rounded-xl bg-slate-200/80 border border-slate-300 p-2.5 sm:p-3.5"
    >
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 min-w-0">
          <KeyboardIcon className="w-4 h-4 shrink-0 text-slate-600" />
          <span className="truncate">
            Typing into: <strong className="text-slate-900">{activeFieldLabel || 'Select a box above'}</strong>
          </span>
        </div>
        <button
          type="button"
          data-no-enter-advance="true"
          onClick={() => setCollapsed((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Show Keyboard
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Hide Keyboard
            </>
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="flex flex-col gap-1.5">
          <div className="flex gap-1.5">{NUMBER_ROW.map((n) => renderCharKey(n))}</div>
          <div className="flex gap-1.5">{TOP_LETTERS.map((l) => renderCharKey(l, true))}</div>
          <div className="flex gap-1.5 px-3 sm:px-5">{MID_LETTERS.map((l) => renderCharKey(l, true))}</div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onMouseDown={(e) => {
                preventFocusLoss(e);
                handleKeyPress('shift');
              }}
              onTouchStart={(e) => {
                preventFocusLoss(e);
                handleKeyPress('shift');
              }}
              aria-pressed={isShifted}
              className={`flex-[1.5] min-h-[44px] rounded-lg border font-semibold text-sm select-none transition-colors ${
                isShifted
                  ? 'bg-sky-600 text-white border-sky-700 shadow-[0_2px_0_0_#0369a1]'
                  : 'bg-slate-300 text-slate-800 border-slate-400 shadow-[0_2px_0_0_#94a3b8] hover:bg-slate-300/80'
              }`}
            >
              Shift
            </button>
            {BOT_LETTERS.map((l) => renderCharKey(l, true))}
            <button
              type="button"
              onMouseDown={(e) => {
                preventFocusLoss(e);
                handleKeyPress('backspace');
              }}
              onTouchStart={(e) => {
                preventFocusLoss(e);
                handleKeyPress('backspace');
              }}
              aria-label="Delete"
              className="flex-[1.5] min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg bg-slate-300 text-slate-800 border border-slate-400 shadow-[0_2px_0_0_#94a3b8] active:translate-y-[1px] active:shadow-none font-semibold text-sm select-none hover:bg-slate-300/80"
            >
              <Delete className="w-4 h-4" />
              <span className="hidden sm:inline">Del</span>
            </button>
          </div>
          <div className="flex gap-1.5">
            {renderCharKey(',')}
            {renderCharKey('.')}
            {renderCharKey("'")}
            {renderCharKey('-')}
            <button
              type="button"
              onMouseDown={(e) => {
                preventFocusLoss(e);
                handleKeyPress('space');
              }}
              onTouchStart={(e) => {
                preventFocusLoss(e);
                handleKeyPress('space');
              }}
              className="flex-[4] min-h-[44px] rounded-lg bg-white border border-slate-300 shadow-[0_2px_0_0_#cbd5e1] active:translate-y-[1px] active:shadow-none text-slate-700 font-medium text-sm select-none hover:bg-slate-50"
            >
              Space
            </button>
            {renderCharKey('!')}
            {renderCharKey('?')}
            <button
              type="button"
              onMouseDown={(e) => {
                preventFocusLoss(e);
                handleKeyPress('enter');
              }}
              onTouchStart={(e) => {
                preventFocusLoss(e);
                handleKeyPress('enter');
              }}
              className="flex-[1.6] min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 text-white border border-emerald-700 shadow-[0_2px_0_0_#047857] active:translate-y-[1px] active:shadow-none font-semibold text-sm select-none hover:bg-emerald-700"
            >
              <CornerDownLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Enter</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
