type Json = Record<string, unknown>;

interface ContentChunk {
  type: string;
  text?: string;
  thinking?: ContentChunk[];
}

export function isMistral(baseURL: string): boolean {
  return /^https?:\/\/([^/]+\.)?mistral\.ai([:/]|$)/i.test(baseURL);
}

export async function mistralFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const body = typeof init?.body === 'string' ? thinkingToChunks(init.body) : init?.body;
  const response = await fetch(input, { ...init, body });
  if (!response.ok || !response.body) return response;

  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  const options = { status: response.status, statusText: response.statusText, headers };
  if (headers.get('content-type')?.includes('text/event-stream')) {
    return new Response(response.body.pipeThrough(new TextDecoderStream()).pipeThrough(chunksToThinking()).pipeThrough(new TextEncoderStream()), options);
  }
  return new Response(flattenReply(await response.text()), options);
}

function thinkingToChunks(body: string): string {
  const request = JSON.parse(body) as { messages?: Json[] };
  for (const message of request.messages ?? []) {
    const { reasoning_content: thinking, content } = message;
    if (typeof thinking !== 'string') continue;
    delete message.reasoning_content;
    message.content = [
      { type: 'thinking', thinking: [{ type: 'text', text: thinking }] },
      ...(typeof content === 'string' && content ? [{ type: 'text', text: content }] : []),
    ];
  }
  return JSON.stringify(request);
}

function chunksToThinking(): TransformStream<string, string> {
  let rest = '';
  return new TransformStream({
    transform(text, controller) {
      const lines = (rest + text).split('\n');
      rest = lines.pop()!;
      for (const line of lines) controller.enqueue(`${flattenLine(line)}\n`);
    },
    flush(controller) {
      if (rest) controller.enqueue(flattenLine(rest));
    },
  });
}

function flattenLine(line: string): string {
  const data = line.startsWith('data:') ? line.slice(5).trim() : '';
  return data.startsWith('{') ? `data: ${flattenReply(data)}` : line;
}

function flattenReply(json: string): string {
  const reply = JSON.parse(json) as { choices?: { delta?: Json; message?: Json }[] };
  for (const { delta, message } of reply.choices ?? []) {
    const part = delta ?? message;
    if (!Array.isArray(part?.content)) continue;
    const chunks = part.content as ContentChunk[];
    const thinking = textOf(chunks.flatMap((chunk) => chunk.thinking ?? []));
    part.content = textOf(chunks);
    if (thinking) part.reasoning_content = thinking;
  }
  return JSON.stringify(reply);
}

function textOf(chunks: ContentChunk[]): string {
  return chunks.map((chunk) => (chunk.type === 'text' ? (chunk.text ?? '') : '')).join('');
}
