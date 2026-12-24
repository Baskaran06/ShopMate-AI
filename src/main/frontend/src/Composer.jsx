import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, LayoutGrid, Mic, Square, Wallet, X } from 'lucide-react';
import { money } from './Products';

function Voice({ enabled, append, notify, disabled }) {
  const active = useRef(null);
  const [state, setState] = useState('');
  useEffect(
    () => () => {
      const task = active.current;
      active.current = null;
      task?.controller.abort();
      task?.stream?.getTracks().forEach((t) => t.stop());
      clearTimeout(task?.timer);
    },
    [],
  );

  async function record() {
    if (active.current) {
      if (state === 'recording') active.current.recorder.stop();
      return;
    }
    if (!enabled) return notify('Voice input needs a Sarvam API key on the server.');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      return notify('Voice input needs a supported browser on HTTPS or localhost.');
    const task = { controller: new AbortController() };
    active.current = task;
    setState('starting');
    notify('Waiting for microphone access…');
    try {
      task.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (active.current !== task) return;
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const recorder = (task.recorder = new MediaRecorder(task.stream, mimeType ? { mimeType } : {}));
      const chunks = [];
      await new Promise((resolve, reject) => {
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onstop = resolve;
        recorder.onerror = reject;
        recorder.start();
        setState('recording');
        notify('Listening… Tap stop when you’re finished.');
        task.timer = setTimeout(() => {
          if (recorder.state === 'recording') recorder.stop();
        }, 27000);
      });
      if (active.current !== task) return;
      task.stream.getTracks().forEach((t) => t.stop());
      setState('processing');
      notify('Transcribing…');
      const type = recorder.mimeType.split(';')[0] || 'audio/webm';
      const form = new FormData();
      form.append('file', new Blob(chunks, { type }), type.includes('mp4') ? 'voice.m4a' : 'voice.webm');
      const res = await fetch('/api/speech/transcribe', {
        method: 'POST',
        body: form,
        signal: AbortSignal.any([task.controller.signal, AbortSignal.timeout(40000)]),
      });
      if (!res.ok) throw new Error();
      const result = await res.json();
      if (!result.transcript) throw new Error();
      if (active.current === task) {
        append(result.transcript);
        notify('');
      }
    } catch (error) {
      if (active.current === task)
        notify(
          error.name === 'NotAllowedError'
            ? 'Allow microphone access to use voice input.'
            : 'Couldn’t transcribe audio. Try again or type your question.',
        );
    } finally {
      task.stream?.getTracks().forEach((t) => t.stop());
      clearTimeout(task.timer);
      if (active.current === task) {
        active.current = null;
        setState('');
      }
    }
  }
  const recording = state === 'recording';
  const label = recording ? 'Stop recording' : 'Voice input';
  return (
    <button
      className={'icon mic' + (recording ? ' recording' : '')}
      disabled={disabled || (!!state && !recording)}
      aria-label={label}
      title={label}
      onClick={record}
    >
      {recording ? <Square fill="currentColor" /> : <Mic />}
    </button>
  );
}

export default function Composer({
  send,
  stop,
  sending,
  categories,
  voice,
  filters,
  updateFilters,
  inputRef,
}) {
  const [text, setText] = useState('');
  const [notice, setNotice] = useState('');
  const { budget, category } = filters;
  function submit() {
    if (!text.trim() || sending) return;
    send(text.trim());
    setText('');
    setNotice('');
  }
  return (
    <div className="input-area">
      <div className="composer">
        <textarea
          aria-label="Ask ShopMate"
          maxLength={2000}
          ref={inputRef}
          rows={2}
          placeholder="Ask me anything about products, prices, or comparisons…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className="actions">
          <label className={budget ? 'applied' : ''}>
            <Wallet />
            <span>{budget ? 'Up to ' + money(budget) : 'Budget'}</span>
            <ChevronDown />
            <select
              value={budget}
              onChange={(e) => updateFilters({ ...filters, budget: e.target.value })}
              aria-label="Budget"
            >
              <option value="">Any budget</option>
              {[500, 1000, 2000, 5000, 10000, 25000, 50000, 75000].map((n) => (
                <option key={n} value={n}>
                  Up to {money(n)}
                </option>
              ))}
            </select>
          </label>
          <label className={category ? 'applied' : ''}>
            <LayoutGrid />
            <span>{category || 'Category'}</span>
            <ChevronDown />
            <select
              value={category}
              onChange={(e) => updateFilters({ ...filters, category: e.target.value })}
              aria-label="Category"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {!sending && (
            <Voice
              enabled={voice}
              notify={setNotice}
              append={(t) => {
                setText((prev) => (prev + ' ' + t).trim().slice(0, 2000));
                inputRef.current?.focus();
              }}
            />
          )}
          {sending ? (
            <button className="send" onClick={stop} aria-label="Stop response">
              <Square size={16} fill="white" />
            </button>
          ) : (
            <button className="send" aria-label="Send question" onClick={submit} disabled={!text.trim()}>
              <ArrowUp size={22} strokeWidth={2.4} />
            </button>
          )}
        </div>
      </div>
      {notice && !sending && (
        <div className="notice" role="status">
          {notice}
          <button aria-label="Dismiss" className="icon" onClick={() => setNotice('')}>
            <X />
          </button>
        </div>
      )}
    </div>
  );
}
