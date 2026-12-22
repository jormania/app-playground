import React, { useRef, useEffect, useState } from 'react';
import { cn } from '../lib/cn';
import { Dictated } from '../../shared/Dictated';

interface AutoExpandingTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  value: string;
  onValueChange: (val: string) => void;
  onCtrlEnter?: () => void;
  /** Optional handle on the element itself, for callers that need to focus it
   *  (Lite's "Give me a question" drops text in and puts the cursor after it).
   *  The component keeps its own ref for auto-sizing; this mirrors it. */
  textareaRef?: React.MutableRefObject<HTMLTextAreaElement | null>;
}

export function AutoExpandingTextarea({
  value,
  onValueChange,
  onCtrlEnter,
  className,
  placeholder,
  disabled,
  textareaRef: externalRef,
  ...props
}: AutoExpandingTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState<'typing' | 'saved' | 'idle'>('idle');

  // Adjust height to fit content
  const adjustHeight = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight}px`;
  };

  useEffect(() => {
    adjustHeight();
  }, [value]);

  useEffect(() => {
    if (externalRef) externalRef.current = textareaRef.current;
  });

  // Handle Ctrl/Cmd + Enter
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (onCtrlEnter) {
        onCtrlEnter();
      }
    }
  };

  // Typed or spoken, it is the same draft.
  const write = (next: string) => {
    onValueChange(next);
    setStatus('typing');
  };

  useEffect(() => {
    if (status !== 'typing') return;

    const timer = setTimeout(() => {
      setStatus('saved');
      const idleTimer = setTimeout(() => {
        setStatus('idle');
      }, 2000);
      return () => clearTimeout(idleTimer);
    }, 1000);

    return () => clearTimeout(timer);
  }, [value, status]);

  return (
    <div className="relative w-full">
      <Dictated value={value} onChange={write} disabled={disabled} label="Speak it instead of writing">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => write(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          className={cn('hb-write', className)}
          {...props}
        />
      </Dictated>
      {status !== 'idle' && (
        <span className="hb-draft">
          {status === 'typing' ? 'Saving draft...' : 'Draft saved on this device'}
        </span>
      )}
    </div>
  );
}
