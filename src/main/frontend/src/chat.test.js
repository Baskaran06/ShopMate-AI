import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask } from './chat.js';

function mockResponse(t, body, status = 200) {
  const bytes = new TextEncoder().encode(body);
  // A byte per chunk covers split CRLF boundaries and multibyte characters.
  const stream = new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  t.mock.method(globalThis, 'fetch', async () => new Response(stream, { status }));
}

test('keeps whitespace, line breaks and Unicode when reading Spring MVC SSE', async (t) => {
  const result = { answer: 'One ₹799\nதமிழ்', productIds: [2], mode: 'ai' };
  mockResponse(
    t,
    'event:token\r\ndata:One\r\n\r\nevent:token\r\ndata: ₹799\r\ndata:தமிழ்\r\n\r\nevent:done\r\ndata:' +
      JSON.stringify(result) +
      '\r\n\r\n',
  );
  let text = '';
  const reply = await ask({ question: 'Hi' }, new AbortController().signal, (token) => {
    text += token;
  });
  assert.equal(text, result.answer);
  assert.deepEqual(reply, result);
});

test('does not store a partial response when the stream is interrupted', async (t) => {
  mockResponse(t, 'event:token\ndata:partial\n\n');
  await assert.rejects(
    ask({}, new AbortController().signal, () => {}),
    /Connection closed/,
  );
});

test('keeps upstream error details out of the chat', async (t) => {
  mockResponse(t, 'provider internal details', 502);
  await assert.rejects(
    ask({}, new AbortController().signal, () => {}),
    /Could not connect/,
  );
});
