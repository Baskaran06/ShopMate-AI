export async function ask(payload, signal, onToken) {
  const response = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
  });
  if (!response.ok || !response.body) throw new Error('Could not connect to ShopMate.');
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop();
      for (const event of events) {
        const lines = event.split(/\r?\n/);
        const name = lines
          .find((line) => line.startsWith('event:'))
          ?.slice(6)
          .trim();
        const data = lines
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5))
          .join('\n');
        if (name === 'token') onToken(data);
        if (name === 'done') {
          const result = JSON.parse(data);
          if (!result.answer || !Array.isArray(result.productIds)) throw new Error('Incomplete answer.');
          return result;
        }
        if (name === 'error') throw new Error('Answer interrupted.');
      }
    }
    throw new Error('Connection closed before the answer was ready.');
  } finally {
    await reader.cancel().catch(() => {});
  }
}
